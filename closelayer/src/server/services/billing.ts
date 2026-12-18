import "server-only";
import { z } from "zod";
import { getIntegrations } from "@/integrations/registry";
import { adminQuery, withUser } from "../db/pool";
import { fail } from "./result";

export interface Subscription {
  plan: "starter" | "professional" | "enterprise"; status: string; seats: number; amountMinor: number; currency: string;
  billingInterval: string; currentPeriodEnd: string; providerCustomerRef: string;
}

export async function getSubscription(userId: string, orgId: string): Promise<Subscription | null> {
  return withUser(userId, async (db) => {
    const r = await db.query("select * from public.subscriptions where organization_id = $1", [orgId]);
    const s = r.rows[0];
    return s ? { plan: s.plan, status: s.status, seats: s.seats, amountMinor: s.amount_minor, currency: s.currency.trim(), billingInterval: s.billing_interval, currentPeriodEnd: s.current_period_end, providerCustomerRef: s.provider_customer_ref } : null;
  });
}

/** SIMULATED plan change through the Stripe mock adapter (software licence fees only). */
export async function changePlan(userId: string, orgId: string, plan: string) {
  const p = z.enum(["starter", "professional", "enterprise"]).parse(plan);
  const customerRef = await withUser(userId, async (db) => {
    const admin = await db.query("select public.is_org_admin($1) as ok", [orgId]);
    if (!admin.rows[0]?.ok) fail("FORBIDDEN", "Only organization owners and admins can change the plan.");
    const r = await db.query("select provider_customer_ref from public.subscriptions where organization_id = $1", [orgId]);
    if (!r.rows[0]) fail("NOT_FOUND", "No subscription.");
    return r.rows[0].provider_customer_ref as string;
  });
  const event = await getIntegrations().billing.changePlan({ customerRef, plan: p });
  await adminQuery(async (db) => {
    const ins = await db.query(
      `insert into public.integration_events (provider, provider_event_id, event_type, organization_id, payload)
       values ($1,$2,$3,$4,$5) on conflict do nothing returning id`, [event.provider, event.eventId, event.type, orgId, JSON.stringify(event.data)]);
    if (!ins.rows[0]) return;
    await db.query(
      `update public.subscriptions set plan = $1, status = 'active', seats = $2, amount_minor = $3, current_period_end = $4,
         billing_interval = $6, currency = $7 where organization_id = $5`,
      [p, event.data.seats, event.data.amountMinor, event.data.currentPeriodEnd, orgId, event.data.interval, event.data.currency]);
    await db.query("select public._audit_internal(null, $1, 'partner', 'billing.plan_changed', 'subscription', null, $2, null)",
      [orgId, JSON.stringify({ plan: p, simulated: true })]);
  });
}
