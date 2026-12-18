-- =====================================================================
-- CloseLayer — authorization helpers, grants and row-level security
--
-- Principle: a user may read or write data only through
--   (a) membership of the owning organization, or
--   (b) membership of an organization that is an explicit participant
--       of the transaction the data belongs to.
-- There is no platform-wide "super user" read path for tenant data.
-- Partner-sourced records (verifications, funding confirmations, partner
-- events, subscriptions) are NOT writable by end users at all.
-- =====================================================================

-- Supabase grants broad default privileges to anon/authenticated on the
-- public schema. Start from zero and grant only what is required.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;
grant usage on schema public to authenticated;

-- ---------------------------------------------------------------------
-- Helper predicates (SECURITY DEFINER so they can read membership tables
-- without recursive RLS evaluation; each is scoped to auth.uid()).
-- ---------------------------------------------------------------------
create or replace function public.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_org and m.user_id = auth.uid())
$$;

create or replace function public.is_org_actor(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_org and m.user_id = auth.uid()
      and m.role in ('owner','admin','member'))
$$;

create or replace function public.is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_org and m.user_id = auth.uid()
      and m.role in ('owner','admin'))
$$;

create or replace function public.can_access_transaction(p_tx uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.transaction_participants p
      join public.memberships m on m.organization_id = p.organization_id
      where p.transaction_id = p_tx and m.user_id = auth.uid())
    or exists (
      select 1 from public.transactions t
      join public.memberships m on m.organization_id = t.created_by_org_id
      where t.id = p_tx and m.user_id = auth.uid())
$$;

-- true when the caller is an acting (non-viewer) member of an organization
-- holding one of p_roles on the transaction
create or replace function public.has_party_role(p_tx uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.transaction_participants p
    join public.memberships m on m.organization_id = p.organization_id
    where p.transaction_id = p_tx and m.user_id = auth.uid()
      and m.role in ('owner','admin','member')
      and p.party_role = any (p_roles))
$$;

create or replace function public.can_act_on_transaction(p_tx uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_party_role(p_tx, array['buyer','seller','buyer_broker','seller_broker',
                                           'buyer_counsel','seller_counsel','escrow_agent'])
    or exists (
      select 1 from public.transactions t
      where t.id = p_tx and public.is_org_actor(t.created_by_org_id))
$$;

create or replace function public.is_creator_actor_on_draft(p_tx uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.transactions t
    where t.id = p_tx and t.status = 'draft' and public.is_org_actor(t.created_by_org_id))
$$;

create or replace function public.can_manage_participants(p_tx uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_party_role(p_tx, array['buyer_broker','seller_broker','buyer_counsel','seller_counsel'])
    or exists (
      select 1 from public.transactions t
      where t.id = p_tx and public.is_org_actor(t.created_by_org_id))
$$;

-- Exact-slug lookup used to invite a counterparty organization to a
-- transaction. Returns only id/name/kind and requires an exact match, so it
-- cannot be used to enumerate the tenant directory.
create or replace function public.lookup_organization_by_slug(p_slug text)
returns table (id uuid, name text, kind text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, o.kind from public.organizations o
  where auth.uid() is not null and o.slug = lower(trim(p_slug))
$$;

create or replace function public.shares_transaction_with(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.transaction_participants p
    where p.organization_id = p_org and public.can_access_transaction(p.transaction_id))
$$;

create or replace function public.can_see_user(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid()
    or exists (
      select 1 from public.memberships a
      join public.memberships b on a.organization_id = b.organization_id
      where a.user_id = auth.uid() and b.user_id = p_user)
    or exists (
      select 1 from public.memberships b
      join public.transaction_participants p on p.organization_id = b.organization_id
      where b.user_id = p_user and public.can_access_transaction(p.transaction_id))
$$;

grant execute on function
  public.is_org_member(uuid), public.is_org_actor(uuid), public.is_org_admin(uuid),
  public.can_access_transaction(uuid), public.has_party_role(uuid, text[]),
  public.can_act_on_transaction(uuid), public.can_manage_participants(uuid), public.is_creator_actor_on_draft(uuid),
  public.shares_transaction_with(uuid), public.can_see_user(uuid),
  public.lookup_organization_by_slug(text)
to authenticated;

-- ---------------------------------------------------------------------
-- Enable RLS on every table. Only the server-side service connection
-- (table owner) bypasses RLS; it is used solely by the auth bootstrap,
-- partner-ingestion and billing services after their own checks.
-- ---------------------------------------------------------------------
alter table public.organizations            enable row level security;
alter table public.users                    enable row level security;
alter table public.memberships              enable row level security;
alter table public.assets                   enable row level security;
alter table public.transactions             enable row level security;
alter table public.transaction_participants enable row level security;
alter table public.documents                enable row level security;
alter table public.document_versions        enable row level security;
alter table public.verification_records     enable row level security;
alter table public.fx_quotes                enable row level security;
alter table public.funding_confirmations    enable row level security;
alter table public.integration_events       enable row level security;
alter table public.closing_conditions       enable row level security;
alter table public.approval_records         enable row level security;
alter table public.settlement_schedules     enable row level security;
alter table public.settlement_line_items    enable row level security;
alter table public.audit_events             enable row level security;
alter table public.subscriptions            enable row level security;

-- ---------------------------------------------------------------------
-- Table and column privileges for the `authenticated` role
-- ---------------------------------------------------------------------
grant select on all tables in schema public to authenticated;

grant update (name, jurisdiction)                                  on public.organizations to authenticated;
grant update (full_name)                                           on public.users to authenticated;
grant update (role, title), delete                                 on public.memberships to authenticated;
grant insert, update (name, jurisdiction, identifiers, attributes) on public.assets to authenticated;
grant insert, update (title, status, target_closing_date, price_minor, deposit_minor)
                                                                   on public.transactions to authenticated;
grant insert                                                       on public.transaction_participants to authenticated;
grant insert, update (title, review_status)                        on public.documents to authenticated;
grant insert                                                       on public.document_versions to authenticated;
grant update (status)                                              on public.fx_quotes to authenticated;
grant insert, update (status, evidence_document_id, waiver_reason) on public.closing_conditions to authenticated;
grant insert                                                       on public.approval_records to authenticated;
grant update (scheduled_closing_at, closing_location, notes)       on public.settlement_schedules to authenticated;
grant insert, update (description, payee_label, amount_minor, sort_order), delete
                                                                   on public.settlement_line_items to authenticated;
-- NOTE: no INSERT/UPDATE/DELETE on verification_records, funding_confirmations,
-- integration_events, audit_events or subscriptions for end users.

-- ---------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------
-- organizations
create policy org_select on public.organizations for select to authenticated
  using (public.is_org_member(id) or public.shares_transaction_with(id));
create policy org_update on public.organizations for update to authenticated
  using (public.is_org_admin(id)) with check (public.is_org_admin(id));

-- users
create policy users_select on public.users for select to authenticated
  using (public.can_see_user(id));
create policy users_update_self on public.users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- memberships
create policy memberships_select on public.memberships for select to authenticated
  using (public.is_org_member(organization_id));
create policy memberships_update on public.memberships for update to authenticated
  using (public.is_org_admin(organization_id)) with check (public.is_org_admin(organization_id));
create policy memberships_delete on public.memberships for delete to authenticated
  using (public.is_org_admin(organization_id) and user_id <> auth.uid());

-- assets
create policy assets_select on public.assets for select to authenticated
  using (public.is_org_member(owner_org_id)
         or exists (select 1 from public.transactions t
                    where t.asset_id = assets.id and public.can_access_transaction(t.id)));
create policy assets_insert on public.assets for insert to authenticated
  with check (public.is_org_actor(owner_org_id) and created_by = auth.uid());
create policy assets_update on public.assets for update to authenticated
  using (public.is_org_actor(owner_org_id)) with check (public.is_org_actor(owner_org_id));

-- transactions
create policy tx_select on public.transactions for select to authenticated
  using (public.can_access_transaction(id));
create policy tx_insert on public.transactions for insert to authenticated
  with check (public.is_org_actor(created_by_org_id) and created_by = auth.uid() and status = 'draft');
create policy tx_update on public.transactions for update to authenticated
  using (public.can_act_on_transaction(id)) with check (public.can_act_on_transaction(id));

-- participants
create policy participants_select on public.transaction_participants for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy participants_insert on public.transaction_participants for insert to authenticated
  with check (public.can_manage_participants(transaction_id) and added_by = auth.uid());

-- documents
create policy documents_select on public.documents for select to authenticated
  using (public.can_access_transaction(transaction_id)
         and (visibility = 'all_parties' or public.is_org_member(owner_org_id)));
create policy documents_insert on public.documents for insert to authenticated
  with check (public.can_act_on_transaction(transaction_id)
              and public.is_org_actor(owner_org_id) and created_by = auth.uid());
create policy documents_update on public.documents for update to authenticated
  using (public.can_act_on_transaction(transaction_id)
         and (visibility = 'all_parties' or public.is_org_member(owner_org_id)))
  with check (public.can_act_on_transaction(transaction_id));

-- document versions (immutable once written)
create policy docver_select on public.document_versions for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_versions.document_id));
create policy docver_insert on public.document_versions for insert to authenticated
  with check (uploaded_by = auth.uid()
              and exists (select 1 from public.documents d
                          where d.id = document_versions.document_id
                            and d.transaction_id = document_versions.transaction_id
                            and public.is_org_actor(d.owner_org_id)
                            and public.can_act_on_transaction(d.transaction_id)));

-- partner-sourced, read-only for users
create policy verif_select on public.verification_records for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy funding_select on public.funding_confirmations for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy intev_select on public.integration_events for select to authenticated
  using ((transaction_id is not null and public.can_access_transaction(transaction_id))
         or (transaction_id is null and organization_id is not null and public.is_org_member(organization_id)));

-- fx quotes: buyer side may accept
create policy fx_select on public.fx_quotes for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy fx_update on public.fx_quotes for update to authenticated
  using (public.has_party_role(transaction_id, array['buyer','buyer_counsel']))
  with check (public.has_party_role(transaction_id, array['buyer','buyer_counsel']));

-- closing conditions
create policy cond_select on public.closing_conditions for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy cond_insert on public.closing_conditions for insert to authenticated
  with check (public.has_party_role(transaction_id,
              array['buyer_broker','seller_broker','buyer_counsel','seller_counsel'])
              -- the creating organization instantiates its template while the deal is a draft
              or public.is_creator_actor_on_draft(transaction_id));
create policy cond_update on public.closing_conditions for update to authenticated
  using (public.has_party_role(transaction_id, array[responsible_party_role, 'buyer_counsel', 'seller_counsel']))
  with check (public.has_party_role(transaction_id, array[responsible_party_role, 'buyer_counsel', 'seller_counsel']));

-- approvals (append-only)
create policy approvals_select on public.approval_records for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy approvals_insert on public.approval_records for insert to authenticated
  with check (decided_by = auth.uid()
              and public.is_org_actor(organization_id)
              and exists (select 1 from public.transaction_participants p
                          where p.transaction_id = approval_records.transaction_id
                            and p.organization_id = approval_records.organization_id
                            and p.party_role = approval_records.party_role));

-- settlement
create policy sched_select on public.settlement_schedules for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy sched_update on public.settlement_schedules for update to authenticated
  using (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel']))
  with check (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel']));
create policy items_select on public.settlement_line_items for select to authenticated
  using (public.can_access_transaction(transaction_id));
create policy items_insert on public.settlement_line_items for insert to authenticated
  with check (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel']));
create policy items_update on public.settlement_line_items for update to authenticated
  using (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel']))
  with check (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel']));
create policy items_delete on public.settlement_line_items for delete to authenticated
  using (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel']));

-- audit (read-only; inserts happen only through SECURITY DEFINER functions)
create policy audit_select on public.audit_events for select to authenticated
  using ((transaction_id is not null and public.can_access_transaction(transaction_id))
         or (transaction_id is null and organization_id is not null and public.is_org_member(organization_id)));

-- subscriptions (org members read; changes only via billing service)
create policy subs_select on public.subscriptions for select to authenticated
  using (public.is_org_member(organization_id));
