-- =====================================================================
-- CloseLayer — integrity rules enforced inside the database
--
-- These rules hold even if application code is bypassed or buggy:
--   * append-only, hash-chained audit trail
--   * transaction state machine with role gates and closing gates
--   * approval "epochs": any change to conditions, settlement items,
--     commercial terms or legal documents makes prior approvals stale
--   * conditions cannot be satisfied without their evidence / linked
--     partner verification
--   * settled / terminal transactions are locked
-- Custom SQLSTATEs (CLnnn) are mapped to domain errors by the app.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------
create or replace function public._touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger organizations_touch before update on public.organizations for each row execute function public._touch_updated_at();
create trigger users_touch         before update on public.users         for each row execute function public._touch_updated_at();
create trigger memberships_touch   before update on public.memberships   for each row execute function public._touch_updated_at();
create trigger assets_touch        before update on public.assets        for each row execute function public._touch_updated_at();
create trigger documents_touch     before update on public.documents     for each row execute function public._touch_updated_at();
create trigger verif_touch         before update on public.verification_records for each row execute function public._touch_updated_at();
create trigger sched_touch         before update on public.settlement_schedules for each row execute function public._touch_updated_at();
create trigger items_touch         before update on public.settlement_line_items for each row execute function public._touch_updated_at();
create trigger subs_touch          before update on public.subscriptions for each row execute function public._touch_updated_at();

-- ---------------------------------------------------------------------
-- Audit trail: append-only + hash chain
-- ---------------------------------------------------------------------
create or replace function public._audit_hash(p_prev text, p_id uuid, p_tx uuid, p_action text,
                                              p_payload jsonb, p_created timestamptz)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(
    p_prev || '|' || p_id::text || '|' || coalesce(p_tx::text, '') || '|' || p_action || '|' ||
    coalesce(p_payload, '{}'::jsonb)::text || '|' ||
    to_char(p_created at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), 'sha256'), 'hex')
$$;

create or replace function public._audit_internal(
  p_tx uuid, p_org uuid, p_actor_kind text, p_action text,
  p_entity_type text, p_entity_id uuid, p_payload jsonb, p_idempotency_key text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_now timestamptz := clock_timestamp();
  v_prev text;
  v_existing uuid;
  v_actor uuid := auth.uid();
begin
  if p_idempotency_key is not null then
    select id into v_existing from public.audit_events where idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
  end if;
  if v_actor is not null and not exists (select 1 from public.users where id = v_actor) then
    v_actor := null;
  end if;
  -- serialize chain appends
  perform pg_advisory_xact_lock(7243001);
  select hash into v_prev from public.audit_events order by seq desc limit 1;
  v_prev := coalesce(v_prev, repeat('0', 64));
  insert into public.audit_events(id, transaction_id, organization_id, actor_user_id, actor_kind,
                                  action, entity_type, entity_id, payload, idempotency_key,
                                  prev_hash, hash, created_at)
  values (v_id, p_tx, p_org, v_actor, p_actor_kind, p_action, p_entity_type, p_entity_id,
          coalesce(p_payload, '{}'::jsonb), p_idempotency_key, v_prev,
          public._audit_hash(v_prev, v_id, p_tx, p_action, coalesce(p_payload, '{}'::jsonb), v_now), v_now);
  return v_id;
exception when unique_violation then
  -- concurrent duplicate with the same idempotency key
  select id into v_existing from public.audit_events where idempotency_key = p_idempotency_key;
  if v_existing is null then raise; end if;
  return v_existing;
end $$;

-- User-callable append (e.g. "document access link issued"). The actor is
-- always auth.uid(); callers cannot spoof identity or write to tenants they
-- cannot access.
create or replace function public.append_audit_event(
  p_transaction_id uuid, p_organization_id uuid, p_action text, p_entity_type text,
  p_entity_id uuid, p_payload jsonb, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'CL007', message = 'authentication required';
  end if;
  if p_transaction_id is not null and not public.can_access_transaction(p_transaction_id) then
    raise exception using errcode = 'CL007', message = 'not a participant of this transaction';
  end if;
  if p_transaction_id is null and (p_organization_id is null or not public.is_org_member(p_organization_id)) then
    raise exception using errcode = 'CL007', message = 'not a member of this organization';
  end if;
  return public._audit_internal(p_transaction_id, p_organization_id, 'user', p_action,
                                p_entity_type, p_entity_id, p_payload, p_idempotency_key);
end $$;
grant execute on function public.append_audit_event(uuid, uuid, text, text, uuid, jsonb, text) to authenticated;

create or replace function public._audit_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'CL011', message = 'audit_events is append-only';
end $$;
create trigger audit_no_update before update or delete on public.audit_events
  for each row execute function public._audit_immutable();
create trigger audit_no_truncate before truncate on public.audit_events
  for each statement execute function public._audit_immutable();

-- Recompute the hash chain; returns the first broken sequence number, if any.
create or replace function public.verify_audit_chain()
returns table (ok boolean, events_checked bigint, first_broken_seq bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  v_prev text := repeat('0', 64);
  v_count bigint := 0;
begin
  for r in select * from public.audit_events order by seq loop
    v_count := v_count + 1;
    if r.prev_hash <> v_prev
       or r.hash <> public._audit_hash(r.prev_hash, r.id, r.transaction_id, r.action, r.payload, r.created_at) then
      return query select false, v_count, r.seq;
      return;
    end if;
    v_prev := r.hash;
  end loop;
  return query select true, v_count, null::bigint;
end $$;
grant execute on function public.verify_audit_chain() to authenticated;

-- ---------------------------------------------------------------------
-- New auth user -> public profile
-- ---------------------------------------------------------------------
create or replace function public._handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users(id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public._handle_new_auth_user();

-- ---------------------------------------------------------------------
-- Memberships: keep at least one owner; only owners grant ownership
-- ---------------------------------------------------------------------
create or replace function public._membership_rules()
returns trigger language plpgsql set search_path = '' as $$
declare v_org uuid := coalesce(new.organization_id, old.organization_id);
begin
  if current_user = 'authenticated' then
    if tg_op = 'UPDATE' and new.role = 'owner' and old.role <> 'owner'
       and not exists (select 1 from public.memberships where organization_id = v_org
                       and user_id = auth.uid() and role = 'owner') then
      raise exception using errcode = 'CL013', message = 'only an owner can grant the owner role';
    end if;
  end if;
  if (tg_op = 'DELETE' and old.role = 'owner') or (tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner') then
    if (select count(*) from public.memberships where organization_id = v_org and role = 'owner') <= 1 then
      raise exception using errcode = 'CL013', message = 'an organization must keep at least one owner';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger memberships_rules before update or delete on public.memberships
  for each row execute function public._membership_rules();

create or replace function public.add_member_by_email(p_org uuid, p_email text, p_role text, p_title text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_id uuid;
begin
  if not public.is_org_admin(p_org) then
    raise exception using errcode = 'CL007', message = 'organization admin role required';
  end if;
  if p_role not in ('admin','member','viewer') then
    raise exception using errcode = 'CL013', message = 'invalid role';
  end if;
  select id into v_user from public.users where email = lower(trim(p_email));
  if v_user is null then
    -- deliberately generic: do not reveal whether an account exists
    raise exception using errcode = 'CL013', message = 'the user must register before being added';
  end if;
  insert into public.memberships(organization_id, user_id, role, title)
  values (p_org, v_user, p_role, coalesce(p_title, ''))
  on conflict (organization_id, user_id) do nothing
  returning id into v_id;
  if v_id is not null then
    perform public._audit_internal(null, p_org, 'user', 'membership.added', 'membership', v_id,
      jsonb_build_object('role', p_role), null);
  end if;
  return v_id;
end $$;
grant execute on function public.add_member_by_email(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Gate helpers (definer: evaluate the full picture regardless of RLS)
-- ---------------------------------------------------------------------
-- Raises when an end user asks about a transaction they cannot access, so
-- these helpers cannot be used as a cross-tenant oracle via RPC.
create or replace function public._assert_tx_access(p_tx uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.can_access_transaction(p_tx) then
    raise exception using errcode = 'CL007', message = 'not a participant of this transaction';
  end if;
end $$;

create or replace function public.open_required_conditions(p_tx uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_tx_access(p_tx);
  return (select count(*)::int from public.closing_conditions c
          where c.transaction_id = p_tx and c.required and c.status not in ('satisfied','waived'));
end $$;

-- An approval slot (kind, party_role) is current when the latest record for
-- that slot at the transaction's current epoch is an 'approve'.
create or replace function public.approvals_complete(p_tx uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_tx_access(p_tx);
  return (
  with t as (select approval_epoch from public.transactions where id = p_tx),
  slots(kind, party_role) as (values
    ('legal_authorization','buyer_counsel'), ('legal_authorization','seller_counsel'),
    ('release_consent','buyer'), ('release_consent','seller')),
  latest as (
    select distinct on (a.kind, a.party_role) a.kind, a.party_role, a.decision
    from public.approval_records a, t
    where a.transaction_id = p_tx and a.approval_epoch = t.approval_epoch
    order by a.kind, a.party_role, a.created_at desc, a.id desc)
  select bool_and(coalesce(l.decision = 'approve', false))
  from slots s left join latest l on l.kind = s.kind and l.party_role = s.party_role);
end $$;
grant execute on function public.open_required_conditions(uuid), public.approvals_complete(uuid) to authenticated;

-- Bump the approval epoch and demote dependent states. Called whenever
-- something that approvals depend on changes.
create or replace function public._bump_approval_epoch(p_tx uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status text; v_new_status text;
begin
  select status into v_status from public.transactions where id = p_tx for update;
  if v_status is null then return; end if;
  if v_status in ('settlement_confirmed','closed','cancelled') then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  v_new_status := v_status;
  if v_status in ('ready_to_close','authorized') and public.open_required_conditions(p_tx) > 0 then
    v_new_status := 'active';
  elsif v_status = 'authorized' then
    v_new_status := 'ready_to_close';
  end if;
  perform set_config('closelayer.system_transition', 'on', true);
  update public.transactions
     set approval_epoch = approval_epoch + 1, status = v_new_status
   where id = p_tx;
  perform set_config('closelayer.system_transition', 'off', true);
  perform public._audit_internal(p_tx, null, 'system', 'approvals.invalidated', 'transaction', p_tx,
    jsonb_build_object('reason', p_reason, 'previous_status', v_status, 'status', v_new_status), null);
end $$;

-- ---------------------------------------------------------------------
-- Transactions: immutability, versioning, state machine, gates
-- ---------------------------------------------------------------------
create or replace function public._tx_before_update()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_is_user boolean := current_user = 'authenticated';
  v_system boolean := coalesce(current_setting('closelayer.system_transition', true), 'off') = 'on';
  v_edge text := old.status || '>' || new.status;
  v_roles text[];
begin
  if old.status in ('closed','cancelled') then
    raise exception using errcode = 'CL004', message = 'transaction is terminal and is locked';
  end if;
  if new.id <> old.id or new.reference <> old.reference or new.asset_id <> old.asset_id
     or new.created_by_org_id <> old.created_by_org_id or new.currency <> old.currency
     or new.template_key <> old.template_key or new.asset_class <> old.asset_class
     or new.created_at <> old.created_at or new.is_simulation <> old.is_simulation
     or new.idempotency_key is distinct from old.idempotency_key
     or new.created_by is distinct from old.created_by then
    raise exception using errcode = 'CL005', message = 'immutable transaction field';
  end if;

  if (new.price_minor, new.deposit_minor) is distinct from (old.price_minor, old.deposit_minor) then
    if old.status <> 'draft' then
      raise exception using errcode = 'CL006', message = 'commercial terms can only change while in draft';
    end if;
    new.approval_epoch := old.approval_epoch + 1;
  end if;

  if new.status <> old.status then
    if not (v_edge = any (array[
      'draft>active','draft>cancelled',
      'active>ready_to_close','active>on_hold','active>cancelled',
      'ready_to_close>authorized','ready_to_close>active','ready_to_close>on_hold','ready_to_close>cancelled',
      'authorized>settlement_confirmed','authorized>ready_to_close','authorized>active','authorized>on_hold',
      'on_hold>active','on_hold>cancelled',
      'settlement_confirmed>closed'])) then
      raise exception using errcode = 'CL008', message = format('invalid state transition %s', v_edge);
    end if;

    -- role gates for end users
    if v_is_user and not v_system then
      v_roles := case new.status
        when 'active'               then array['buyer','seller','buyer_broker','seller_broker','buyer_counsel','seller_counsel']
        when 'ready_to_close'       then array['buyer_broker','seller_broker','buyer_counsel','seller_counsel']
        when 'authorized'           then array['buyer_counsel','seller_counsel']
        when 'on_hold'              then array['buyer_broker','seller_broker','buyer_counsel','seller_counsel']
        when 'cancelled'            then array['buyer','seller','buyer_counsel','seller_counsel']
        when 'closed'               then array['buyer_counsel','seller_counsel']
        else array[]::text[] end;
      if new.status = 'settlement_confirmed' then
        raise exception using errcode = 'CL007',
          message = 'settlement can only be confirmed by a partner confirmation record';
      end if;
      if not public.has_party_role(new.id, v_roles) then
        raise exception using errcode = 'CL007', message = format('your party role cannot move the transaction to %s', new.status);
      end if;
    end if;

    -- closing gates (apply to everyone, including the service connection)
    if new.status in ('ready_to_close','authorized') and public.open_required_conditions(new.id) > 0 then
      raise exception using errcode = 'CL001', message = 'required closing conditions are outstanding';
    end if;
    if new.status = 'authorized' and not public.approvals_complete(new.id) then
      raise exception using errcode = 'CL002', message = 'legal authorizations and release consents are missing or stale';
    end if;
    if new.status = 'settlement_confirmed' then
      if not exists (select 1 from public.funding_confirmations f
                     where f.transaction_id = new.id and f.kind = 'disbursement'
                       and f.status = 'confirmed' and f.approval_epoch = new.approval_epoch) then
        raise exception using errcode = 'CL003', message = 'no partner disbursement confirmation for the current approvals';
      end if;
    end if;
  end if;

  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger tx_before_update before update on public.transactions
  for each row execute function public._tx_before_update();

create or replace function public._tx_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public._audit_internal(new.id, new.created_by_org_id, 'user', 'transaction.created', 'transaction', new.id,
      jsonb_build_object('reference', new.reference, 'price_minor', new.price_minor, 'currency', new.currency,
                         'template', new.template_key), null);
  else
    if new.status <> old.status then
      perform public._audit_internal(new.id, null,
        case when coalesce(current_setting('closelayer.system_transition', true), 'off') = 'on' then 'system' else 'user' end,
        'transaction.status_changed', 'transaction', new.id,
        jsonb_build_object('from', old.status, 'to', new.status, 'version', new.version), null);
    end if;
    if (new.price_minor, new.deposit_minor) is distinct from (old.price_minor, old.deposit_minor) then
      perform public._audit_internal(new.id, null, 'user', 'transaction.terms_changed', 'transaction', new.id,
        jsonb_build_object('price_minor', new.price_minor, 'deposit_minor', new.deposit_minor), null);
    end if;
  end if;
  return null;
end $$;
create trigger tx_after_write after insert or update on public.transactions
  for each row execute function public._tx_after_write();

create or replace function public._participant_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public._audit_internal(new.transaction_id, new.organization_id, 'user', 'participant.added',
    'transaction_participant', new.id, jsonb_build_object('party_role', new.party_role), null);
  return null;
end $$;
create trigger participants_after_insert after insert on public.transaction_participants
  for each row execute function public._participant_after_insert();

-- ---------------------------------------------------------------------
-- Closing conditions
-- ---------------------------------------------------------------------
create or replace function public._tx_is_locked(p_tx uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_tx_access(p_tx);
  return coalesce((select status in ('settlement_confirmed','closed','cancelled')
                   from public.transactions where id = p_tx), false);
end $$;
grant execute on function public._tx_is_locked(uuid) to authenticated;

create or replace function public._condition_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare v_ok boolean;
begin
  if public._tx_is_locked(new.transaction_id) then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  if tg_op = 'UPDATE' then
    if new.transaction_id <> old.transaction_id or new.code <> old.code then
      raise exception using errcode = 'CL005', message = 'immutable condition field';
    end if;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'satisfied' then
      if new.requires_evidence then
        if new.evidence_document_id is null or not exists (
             select 1 from public.documents d join public.document_versions v on v.document_id = d.id
             where d.id = new.evidence_document_id and d.transaction_id = new.transaction_id) then
          raise exception using errcode = 'CL009', message = 'this condition requires an uploaded evidence document';
        end if;
      end if;
      if new.linked_verification_id is not null then
        select (status = 'verified' and (expires_at is null or expires_at > now())) into v_ok
          from public.verification_records where id = new.linked_verification_id and transaction_id = new.transaction_id;
        if not coalesce(v_ok, false) then
          raise exception using errcode = 'CL009', message = 'the linked partner verification is not currently verified';
        end if;
      end if;
      if new.linked_funding_kind is not null then
        if not exists (select 1 from public.funding_confirmations f
                       where f.transaction_id = new.transaction_id and f.kind = new.linked_funding_kind
                         and f.status = 'confirmed') then
          raise exception using errcode = 'CL009', message = 'no confirmed partner funding record for this condition';
        end if;
      end if;
    elsif new.status = 'waived' then
      if coalesce(char_length(trim(new.waiver_reason)), 0) < 10 then
        raise exception using errcode = 'CL009', message = 'a waiver requires a written reason (min. 10 characters)';
      end if;
      if current_user = 'authenticated'
         and not public.has_party_role(new.transaction_id, array['buyer_counsel','seller_counsel']) then
        raise exception using errcode = 'CL007', message = 'only counsel may waive a closing condition';
      end if;
    end if;

    if new.status in ('satisfied','waived','failed') then
      new.resolved_by := auth.uid();
      new.resolved_at := now();
    else
      new.resolved_by := null;
      new.resolved_at := null;
      new.waiver_reason := null;
    end if;
    if tg_op = 'UPDATE' then new.version := old.version + 1; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger conditions_before_write before insert or update on public.closing_conditions
  for each row execute function public._condition_before_write();

create or replace function public._condition_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public._audit_internal(new.transaction_id, null, 'user', 'condition.added', 'closing_condition', new.id,
      jsonb_build_object('code', new.code, 'required', new.required), null);
    if new.required and new.status not in ('satisfied','waived') then
      perform public._bump_approval_epoch(new.transaction_id, 'condition added: ' || new.code);
    end if;
  elsif new.status is distinct from old.status or new.required is distinct from old.required then
    perform public._audit_internal(new.transaction_id, null, 'user', 'condition.status_changed', 'closing_condition', new.id,
      jsonb_build_object('code', new.code, 'from', old.status, 'to', new.status,
                         'waiver_reason', new.waiver_reason, 'evidence_document_id', new.evidence_document_id), null);
    perform public._bump_approval_epoch(new.transaction_id, 'condition changed: ' || new.code);
  end if;
  return null;
end $$;
create trigger conditions_after_write after insert or update on public.closing_conditions
  for each row execute function public._condition_after_write();

-- ---------------------------------------------------------------------
-- Approvals (append-only, bound to the current epoch)
-- ---------------------------------------------------------------------
create or replace function public._approval_before_insert()
returns trigger language plpgsql set search_path = '' as $$
declare v_tx record;
begin
  select status, approval_epoch into v_tx from public.transactions where id = new.transaction_id;
  if v_tx is null then
    raise exception using errcode = 'CL010', message = 'unknown transaction';
  end if;
  if new.decision = 'approve' and v_tx.status <> 'ready_to_close' then
    raise exception using errcode = 'CL010', message = 'approvals can only be given while the transaction is ready to close';
  end if;
  if new.decision = 'revoke' and v_tx.status not in ('ready_to_close','authorized') then
    raise exception using errcode = 'CL010', message = 'nothing to revoke in the current state';
  end if;
  if current_user = 'authenticated' and new.decided_by <> auth.uid() then
    raise exception using errcode = 'CL007', message = 'approvals must be recorded by the deciding user';
  end if;
  if not exists (select 1 from public.transaction_participants p
                 where p.transaction_id = new.transaction_id and p.organization_id = new.organization_id
                   and p.party_role = new.party_role) then
    raise exception using errcode = 'CL010', message = 'organization does not hold that party role';
  end if;
  if not exists (select 1 from public.memberships m where m.organization_id = new.organization_id
                 and m.user_id = new.decided_by and m.role in ('owner','admin','member')) then
    raise exception using errcode = 'CL007', message = 'decider is not an acting member of the organization';
  end if;
  -- always bind to the CURRENT epoch; clients cannot choose it
  new.approval_epoch := v_tx.approval_epoch;
  new.created_at := clock_timestamp();
  return new;
end $$;
create trigger approvals_before_insert before insert on public.approval_records
  for each row execute function public._approval_before_insert();

create or replace function public._approval_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public._audit_internal(new.transaction_id, new.organization_id, 'user',
    'approval.' || case when new.decision = 'approve' then 'recorded' else 'revoked' end,
    'approval_record', new.id,
    jsonb_build_object('kind', new.kind, 'party_role', new.party_role, 'epoch', new.approval_epoch), null);
  if new.decision = 'revoke' and (select status from public.transactions where id = new.transaction_id) = 'authorized' then
    perform set_config('closelayer.system_transition', 'on', true);
    update public.transactions set status = 'ready_to_close' where id = new.transaction_id;
    perform set_config('closelayer.system_transition', 'off', true);
  end if;
  return null;
end $$;
create trigger approvals_after_insert after insert on public.approval_records
  for each row execute function public._approval_after_insert();

create or replace function public._immutable_row()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'CL011', message = format('%s rows are immutable', tg_table_name);
end $$;
create trigger approvals_immutable before update or delete on public.approval_records
  for each row execute function public._immutable_row();
create trigger docver_immutable before update or delete on public.document_versions
  for each row execute function public._immutable_row();

-- ---------------------------------------------------------------------
-- Documents & versions
-- ---------------------------------------------------------------------
create or replace function public._docver_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_doc record;
begin
  select id, transaction_id, current_version into v_doc from public.documents where id = new.document_id for update;
  if v_doc.id is null or v_doc.transaction_id <> new.transaction_id then
    raise exception using errcode = 'CL014', message = 'document/transaction mismatch';
  end if;
  if public._tx_is_locked(new.transaction_id) then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  new.version := v_doc.current_version + 1;
  new.created_at := now();
  return new;
end $$;
create trigger docver_before_insert before insert on public.document_versions
  for each row execute function public._docver_before_insert();

create or replace function public._docver_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cat text;
begin
  update public.documents set current_version = new.version, review_status = 'submitted'
   where id = new.document_id returning category into v_cat;
  perform public._audit_internal(new.transaction_id, null, 'user', 'document.version_uploaded', 'document', new.document_id,
    jsonb_build_object('version', new.version, 'sha256', new.sha256, 'file_name', new.file_name, 'size_bytes', new.size_bytes), null);
  -- a revised legal instrument invalidates prior approvals
  if new.version > 1 and v_cat in ('title','bill_of_sale','purchase_agreement','closing_statement','protocol_of_delivery') then
    perform public._bump_approval_epoch(new.transaction_id, 'legal document revised: ' || v_cat);
  end if;
  return null;
end $$;
create trigger docver_after_insert after insert on public.document_versions
  for each row execute function public._docver_after_insert();

create or replace function public._document_after_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.review_status is distinct from old.review_status then
    perform public._audit_internal(new.transaction_id, null, 'user', 'document.review_status_changed', 'document', new.id,
      jsonb_build_object('from', old.review_status, 'to', new.review_status), null);
  end if;
  return null;
end $$;
create trigger documents_after_update after update on public.documents
  for each row execute function public._document_after_update();

-- ---------------------------------------------------------------------
-- Partner records: verification, funding, FX
-- ---------------------------------------------------------------------
create or replace function public._verification_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    perform public._audit_internal(new.transaction_id, new.subject_org_id, 'partner', 'verification.status_changed',
      'verification_record', new.id,
      jsonb_build_object('kind', new.kind, 'provider', new.provider, 'status', new.status, 'simulated', true), null);
  end if;
  -- a verification that lapses re-opens any condition that relied on it
  if tg_op = 'UPDATE' and old.status = 'verified' and new.status <> 'verified' then
    if not public._tx_is_locked(new.transaction_id) then
      update public.closing_conditions set status = 'open'
       where linked_verification_id = new.id and status = 'satisfied';
    end if;
  end if;
  return null;
end $$;
create trigger verification_after_write after insert or update on public.verification_records
  for each row execute function public._verification_after_write();

create or replace function public._funding_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public._audit_internal(new.transaction_id, null, 'partner', 'funding.' || new.kind || '_' || new.status,
    'funding_confirmation', new.id,
    jsonb_build_object('provider', new.provider, 'amount_minor', new.amount_minor, 'currency', new.currency,
                       'provider_reference', new.provider_reference, 'simulated', true), null);
  return null;
end $$;
create trigger funding_after_write after insert or update on public.funding_confirmations
  for each row execute function public._funding_after_write();

create unique index fx_one_accepted_per_tx on public.fx_quotes(transaction_id) where status = 'accepted';

create or replace function public._fx_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if not (old.status = 'indicative' and new.status = 'accepted') then
      raise exception using errcode = 'CL012', message = 'only an indicative quote can be accepted';
    end if;
    if old.valid_until <= now() then
      raise exception using errcode = 'CL012', message = 'this quote has expired; request a new indicative quote';
    end if;
    new.accepted_by := auth.uid();
    new.accepted_at := now();
  end if;
  return new;
end $$;
create trigger fx_before_update before update on public.fx_quotes
  for each row execute function public._fx_before_update();

create or replace function public._fx_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public._audit_internal(new.transaction_id, null,
    case when tg_op = 'INSERT' then 'partner' else 'user' end,
    'fx_quote.' || new.status, 'fx_quote', new.id,
    jsonb_build_object('pair', new.sell_currency || '/' || new.buy_currency, 'rate', new.rate::text,
                       'buy_amount_minor', new.buy_amount_minor, 'simulated', true), null);
  return null;
end $$;
create trigger fx_after_write after insert or update of status on public.fx_quotes
  for each row execute function public._fx_after_write();

-- ---------------------------------------------------------------------
-- Settlement line items
-- ---------------------------------------------------------------------
create or replace function public._item_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row public.settlement_line_items := case when tg_op = 'DELETE' then old else new end;
begin
  if public._tx_is_locked(v_row.transaction_id) then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  if tg_op <> 'DELETE' then
    if not exists (select 1 from public.settlement_schedules s join public.transactions t on t.id = s.transaction_id
                   where s.id = new.schedule_id and s.transaction_id = new.transaction_id and t.currency = new.currency) then
      raise exception using errcode = 'CL014', message = 'line item must match its schedule and transaction currency';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger items_before_write before insert or update or delete on public.settlement_line_items
  for each row execute function public._item_before_write();

create or replace function public._item_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row public.settlement_line_items := case when tg_op = 'DELETE' then old else new end;
begin
  perform public._audit_internal(v_row.transaction_id, null, 'user', 'settlement.item_' || lower(tg_op)::text,
    'settlement_line_item', v_row.id,
    jsonb_build_object('description', v_row.description, 'amount_minor', v_row.amount_minor, 'party', v_row.party), null);
  perform public._bump_approval_epoch(v_row.transaction_id, 'settlement schedule changed');
  return null;
end $$;
create trigger items_after_write after insert or update or delete on public.settlement_line_items
  for each row execute function public._item_after_write();

-- ---------------------------------------------------------------------
-- Settlement schedule bootstrap for new transactions (idempotent)
-- ---------------------------------------------------------------------
create or replace function public.initialize_settlement_schedule(p_tx uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_tx public.transactions; v_id uuid;
begin
  if not public.can_act_on_transaction(p_tx) then
    raise exception using errcode = 'CL007', message = 'not an acting participant of this transaction';
  end if;
  select * into v_tx from public.transactions where id = p_tx;
  select id into v_id from public.settlement_schedules where transaction_id = p_tx;
  if v_id is not null then return v_id; end if;
  insert into public.settlement_schedules (transaction_id, currency) values (p_tx, v_tx.currency) returning id into v_id;
  insert into public.settlement_line_items (schedule_id, transaction_id, party, direction, category, description, payee_label, amount_minor, currency, sort_order)
  values (v_id, p_tx, 'buyer', 'debit', 'purchase_price', 'Purchase price', 'Seller', v_tx.price_minor, v_tx.currency, 10),
         (v_id, p_tx, 'seller', 'credit', 'purchase_price', 'Purchase price', 'Buyer', v_tx.price_minor, v_tx.currency, 10);
  if v_tx.deposit_minor > 0 then
    insert into public.settlement_line_items (schedule_id, transaction_id, party, direction, category, description, payee_label, amount_minor, currency, sort_order)
    values (v_id, p_tx, 'buyer', 'credit', 'deposit_credit', 'Deposit held by escrow partner', 'Escrow partner', v_tx.deposit_minor, v_tx.currency, 20);
  end if;
  return v_id;
end $$;
grant execute on function public.initialize_settlement_schedule(uuid) to authenticated;
