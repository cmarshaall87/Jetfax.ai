-- =====================================================================
-- CloseLayer: transaction invitations ("one deal, one link, one closing")
--
-- A participant who may manage participants invites a counterparty by
-- email. The invitation link carries a random token; only its SHA-256 hash
-- is stored. Accepting requires BOTH the link (token) AND being signed in
-- with the invited email address, and the acceptor chooses one of their
-- own organizations in which they hold an acting role.
--
-- No email is sent by this prototype: the inviter copies the link.
-- =====================================================================

create table public.transaction_invitations (
  id               uuid primary key default gen_random_uuid(),
  transaction_id   uuid not null references public.transactions(id) on delete cascade,
  party_role       text not null check (party_role in (
                     'buyer','seller','buyer_broker','seller_broker',
                     'buyer_counsel','seller_counsel','escrow_agent','observer')),
  email            text not null check (email = lower(email) and char_length(email) <= 254
                                        and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  token_hash       text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status           text not null default 'pending' check (status in ('pending','accepted','revoked')),
  invited_by       uuid references public.users(id) on delete set null,
  accepted_by      uuid references public.users(id) on delete set null,
  accepted_org_id  uuid references public.organizations(id) on delete restrict,
  expires_at       timestamptz not null default now() + interval '14 days',
  created_at       timestamptz not null default now(),
  accepted_at      timestamptz,
  check (status <> 'accepted' or (accepted_by is not null and accepted_org_id is not null and accepted_at is not null))
);
-- one open invitation per role per transaction
create unique index invitations_pending_role_uq on public.transaction_invitations(transaction_id, party_role) where status = 'pending';
create index invitations_tx_idx on public.transaction_invitations(transaction_id);

alter table public.transaction_invitations enable row level security;

-- token_hash is never readable by end users
grant select (id, transaction_id, party_role, email, status, invited_by, accepted_by, accepted_org_id, expires_at, created_at, accepted_at)
  on public.transaction_invitations to authenticated;
grant insert (id, transaction_id, party_role, email, token_hash, invited_by) on public.transaction_invitations to authenticated;
grant update (status) on public.transaction_invitations to authenticated;

create policy invitations_select on public.transaction_invitations for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy invitations_insert on public.transaction_invitations for insert to authenticated
  with check (public.can_manage_participants(transaction_id) and invited_by = auth.uid() and status = 'pending');
create policy invitations_revoke on public.transaction_invitations for update to authenticated
  using (public.can_manage_participants(transaction_id) and status = 'pending')
  with check (status = 'revoked');

create or replace function public._invitation_before_write()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if public._tx_is_locked(new.transaction_id) then
      raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
    end if;
    if exists (select 1 from public.transaction_participants p
                where p.transaction_id = new.transaction_id and p.party_role = new.party_role
                  and new.party_role in ('buyer','seller')) then
      raise exception using errcode = 'CL014', message = 'that principal role is already filled on this transaction';
    end if;
  elsif tg_op = 'UPDATE' then
    -- only pending -> revoked by users; acceptance happens in accept_invitation()
    if old.status <> 'pending' and current_user = 'authenticated' then
      raise exception using errcode = 'CL005', message = 'invitation is no longer pending';
    end if;
  end if;
  return new;
end $$;
create trigger invitations_before_write before insert or update on public.transaction_invitations
  for each row execute function public._invitation_before_write();

create or replace function public._invitation_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public._audit_internal(new.transaction_id, null, 'user', 'participant.invited', 'transaction_invitation', new.id,
      jsonb_build_object('party_role', new.party_role, 'email_domain', split_part(new.email, '@', 2)), null);
  elsif new.status is distinct from old.status then
    perform public._audit_internal(new.transaction_id, new.accepted_org_id, 'user', 'participant.invitation_' || new.status,
      'transaction_invitation', new.id, jsonb_build_object('party_role', new.party_role), null);
  end if;
  return null;
end $$;
create trigger invitations_after_write after insert or update on public.transaction_invitations
  for each row execute function public._invitation_after_write();

create or replace function public._invitation_hash(p_token text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
$$;

-- Preview for the holder of a valid link. Returns nothing for an unknown id or wrong token,
-- so it cannot be used to enumerate transactions.
create or replace function public.invitation_preview(p_id uuid, p_token text)
returns table (
  invitation_id uuid, transaction_id uuid, transaction_reference text, transaction_title text, asset_class text,
  price_minor bigint, currency text, party_role text, invited_by_name text, invited_by_org text,
  email_matches boolean, status text, expired boolean, already_participant boolean)
language sql stable security definer set search_path = '' as $$
  select i.id, t.id, t.reference, t.title, t.asset_class, t.price_minor, trim(t.currency), i.party_role,
         u.full_name, o.name,
         i.email = (select lower(x.email) from public.users x where x.id = auth.uid()),
         i.status, i.expires_at < now(),
         public.can_access_transaction(t.id)
    from public.transaction_invitations i
    join public.transactions t on t.id = i.transaction_id
    left join public.users u on u.id = i.invited_by
    left join public.organizations o on o.id = t.created_by_org_id
   where auth.uid() is not null
     and i.id = p_id
     and p_token is not null and char_length(p_token) between 32 and 128
     and i.token_hash = public._invitation_hash(p_token)
$$;

create or replace function public.accept_invitation(p_id uuid, p_token text, p_org uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.transaction_invitations; v_email text;
begin
  if auth.uid() is null then
    raise exception using errcode = 'CL007', message = 'sign in to accept an invitation';
  end if;
  select * into v from public.transaction_invitations
   where id = p_id and p_token is not null and token_hash = public._invitation_hash(p_token)
   for update;
  if not found then
    raise exception using errcode = 'CL007', message = 'invitation link is invalid';
  end if;
  if v.status <> 'pending' then
    raise exception using errcode = 'CL005', message = 'this invitation has already been used or revoked';
  end if;
  if v.expires_at < now() then
    raise exception using errcode = 'CL005', message = 'this invitation has expired; ask for a new link';
  end if;
  select lower(email) into v_email from public.users where id = auth.uid();
  if v_email is distinct from v.email then
    raise exception using errcode = 'CL007', message = 'this invitation was issued to a different email address';
  end if;
  if not public.is_org_actor(p_org) then
    raise exception using errcode = 'CL007', message = 'you do not hold an acting role in that organization';
  end if;
  -- (the acceptor is not a participant yet, so check the status directly)
  if exists (select 1 from public.transactions t where t.id = v.transaction_id
              and t.status in ('settlement_confirmed','closed','cancelled')) then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  begin
    insert into public.transaction_participants (transaction_id, organization_id, party_role, lead_user_id, added_by)
    values (v.transaction_id, p_org, v.party_role, auth.uid(), v.invited_by);
  exception when unique_violation then
    raise exception using errcode = 'CL014', message = 'that role is already filled on this transaction';
  end;
  update public.transaction_invitations
     set status = 'accepted', accepted_by = auth.uid(), accepted_org_id = p_org, accepted_at = now()
   where id = v.id;
  return v.transaction_id;
end $$;

revoke all on function public._invitation_hash(text), public._invitation_before_write(), public._invitation_after_write()
  from anon, authenticated, public;
grant execute on function public.invitation_preview(uuid, text), public.accept_invitation(uuid, text, uuid) to authenticated;
