-- =====================================================================
-- CloseLayer — pay-at-closing software fee
--
-- Nothing is charged upfront. A FIXED fee by deal size (never a share of
-- commission) is paid at settlement by the independent escrow provider out
-- of one broker's commission disbursement, only after that broker records
-- consent. The fee appears in the closing statement that every party
-- approves; consenting or re-pointing it invalidates earlier approvals.
-- CloseLayer never receives, holds or moves client funds through this path:
-- the escrow provider executes all disbursements under its own controls.
-- PROPOSED test prices; keep in step with src/core/pricing.ts (tested).
-- =====================================================================

create or replace function public.closing_fee_minor(p_price bigint, p_currency text)
returns bigint language sql immutable set search_path = '' as $$
  select case
    when p_currency not in ('USD','EUR','GBP','CHF') or p_price is null or p_price <= 0 then null
    when p_price <=     25000000 then  19900
    when p_price <=    100000000 then  29900
    when p_price <=    500000000 then  59900
    when p_price <=   1500000000 then  99900
    else 199900 end
$$;
grant execute on function public.closing_fee_minor(bigint, text) to authenticated;

alter table public.settlement_schedules
  add column fee_minor            bigint check (fee_minor > 0),
  add column fee_item_id          uuid references public.settlement_line_items(id) on delete set null,
  add column fee_authorized_role  text check (fee_authorized_role in ('buyer_broker','seller_broker')),
  add column fee_authorized_org   uuid references public.organizations(id) on delete restrict,
  add column fee_authorized_by    uuid references public.users(id) on delete set null,
  add column fee_authorized_at    timestamptz,
  add constraint fee_consent_complete check (
    (fee_minor is null and fee_authorized_at is null and fee_authorized_org is null and fee_authorized_role is null)
    or (fee_minor is not null and fee_authorized_at is not null and fee_authorized_org is not null and fee_authorized_role is not null));
-- Users cannot write these columns directly (column-level UPDATE grant on
-- settlement_schedules is unchanged); only the functions below set them.

-- Brokers may document their own commission lines; everything else in the
-- closing statement stays with counsel. Every party approves the result.
drop policy items_insert on public.settlement_line_items;
drop policy items_update on public.settlement_line_items;
drop policy items_delete on public.settlement_line_items;
create policy items_insert on public.settlement_line_items for insert to authenticated
  with check (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel'])
           or (category = 'commission' and public.has_party_role(transaction_id, array['buyer_broker','seller_broker'])));
create policy items_update on public.settlement_line_items for update to authenticated
  using (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel'])
      or (category = 'commission' and public.has_party_role(transaction_id, array['buyer_broker','seller_broker'])))
  with check (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel'])
           or (category = 'commission' and public.has_party_role(transaction_id, array['buyer_broker','seller_broker'])));
create policy items_delete on public.settlement_line_items for delete to authenticated
  using (public.has_party_role(transaction_id, array['buyer_counsel','seller_counsel'])
      or (category = 'commission' and public.has_party_role(transaction_id, array['buyer_broker','seller_broker'])));

-- A broker consents to the fee being paid from one commission line.
create or replace function public.authorize_closing_fee(p_tx uuid, p_item uuid, p_org uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_tx public.transactions; v_item public.settlement_line_items; v_sched public.settlement_schedules;
  v_role text; v_fee bigint;
begin
  select p.party_role into v_role
    from public.transaction_participants p
   where p.transaction_id = p_tx and p.organization_id = p_org and p.party_role in ('buyer_broker','seller_broker')
   order by p.party_role limit 1;
  if v_role is null or not public.is_org_actor(p_org) then
    raise exception using errcode = 'CL007', message = 'only a broker on this transaction can consent to the closing fee';
  end if;
  select * into v_tx from public.transactions where id = p_tx for update;
  if v_tx.status in ('settlement_confirmed','closed','cancelled') then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  select * into v_sched from public.settlement_schedules where transaction_id = p_tx for update;
  if v_sched.id is null then
    raise exception using errcode = 'CL014', message = 'no settlement schedule';
  end if;
  if v_sched.fee_authorized_org is not null and v_sched.fee_authorized_org <> p_org then
    raise exception using errcode = 'CL007', message = 'the closing fee is already paid from another broker''s commission';
  end if;
  select * into v_item from public.settlement_line_items where id = p_item and transaction_id = p_tx;
  if v_item.id is null or v_item.category <> 'commission' or v_item.direction <> 'debit' then
    raise exception using errcode = 'CL014', message = 'the closing fee must be paid from a commission line of this transaction';
  end if;
  v_fee := public.closing_fee_minor(v_tx.price_minor, v_tx.currency);
  if v_fee is null then
    raise exception using errcode = 'CL014', message = 'the closing fee cannot be deducted in this currency; it is invoiced instead';
  end if;
  if v_fee > v_item.amount_minor then
    raise exception using errcode = 'CL014', message = 'the commission line is smaller than the closing fee';
  end if;
  update public.settlement_schedules
     set fee_minor = v_fee, fee_item_id = p_item, fee_authorized_role = v_role, fee_authorized_org = p_org,
         fee_authorized_by = auth.uid(), fee_authorized_at = now()
   where id = v_sched.id;
  perform public._audit_internal(p_tx, p_org, 'user', 'settlement.closing_fee_authorized', 'settlement_line_item', p_item,
    jsonb_build_object('fee_minor', v_fee, 'currency', v_tx.currency, 'party_role', v_role, 'from', v_item.description), null);
  perform public._bump_approval_epoch(p_tx, 'closing fee consent changed');
  return v_fee;
end $$;
grant execute on function public.authorize_closing_fee(uuid, uuid, uuid) to authenticated;

-- The consenting broker may withdraw consent before authorization; the deal
-- then cannot be authorized until the fee is arranged (or invoiced off-platform
-- under an Enterprise agreement, which this prototype does not model).
create or replace function public.withdraw_closing_fee(p_tx uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_sched public.settlement_schedules; v_status text;
begin
  select status into v_status from public.transactions where id = p_tx for update;
  select * into v_sched from public.settlement_schedules where transaction_id = p_tx for update;
  if v_sched.fee_authorized_org is null or not public.is_org_actor(v_sched.fee_authorized_org)
     or not public.has_party_role(p_tx, array[v_sched.fee_authorized_role]) then
    raise exception using errcode = 'CL007', message = 'only the consenting broker can withdraw consent';
  end if;
  if v_status in ('settlement_confirmed','closed','cancelled') then
    raise exception using errcode = 'CL004', message = 'transaction is settled or terminal and is locked';
  end if;
  update public.settlement_schedules
     set fee_minor = null, fee_item_id = null, fee_authorized_role = null, fee_authorized_org = null,
         fee_authorized_by = null, fee_authorized_at = null
   where id = v_sched.id;
  perform public._audit_internal(p_tx, v_sched.fee_authorized_org, 'user', 'settlement.closing_fee_withdrawn', 'settlement_schedule', v_sched.id, '{}'::jsonb, null);
  perform public._bump_approval_epoch(p_tx, 'closing fee consent changed');
end $$;
grant execute on function public.withdraw_closing_fee(uuid) to authenticated;

-- The fee follows the agreed price (a price change already invalidates approvals).
create or replace function public._tx_fee_follows_price()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.settlement_schedules
     set fee_minor = coalesce(public.closing_fee_minor(new.price_minor, new.currency), fee_minor)
   where transaction_id = new.id and fee_minor is not null;
  return null;
end $$;
create trigger tx_fee_follows_price after update of price_minor on public.transactions
  for each row when (new.price_minor is distinct from old.price_minor)
  execute function public._tx_fee_follows_price();
