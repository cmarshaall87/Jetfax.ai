import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { adminQuery, withUser } from "../db/pool";
import { fail } from "./result";

export const ORG_KINDS = ["family_office", "private_buyer", "seller_entity", "brokerage", "law_firm", "escrow_partner", "financial_institution", "corporate"] as const;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12, "Use at least 12 characters").max(128)
    .regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number"),
  organizationName: z.string().trim().min(2).max(160),
  organizationKind: z.enum(ORG_KINDS),
  jurisdiction: z.string().trim().min(2).max(80),
});

/**
 * Create the first organization for a newly registered user.
 * Privileged by necessity (the user has no membership yet); it only ever
 * grants the registering user ownership of a brand-new organization.
 */
export async function bootstrapOrganization(userId: string, org: { name: string; kind: string; jurisdiction: string }) {
  const base = org.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "org";
  const slug = `${base}-${randomBytes(3).toString("hex")}`;
  return adminQuery(async (db) => {
    const has = await db.query("select 1 from public.memberships where user_id = $1", [userId]);
    if (has.rowCount) fail("MEMBERSHIP_RULE", "This account already belongs to an organization.");
    const o = await db.query(
      "insert into public.organizations (name, slug, kind, jurisdiction, is_fictional) values ($1,$2,$3,$4,true) returning id",
      [org.name, slug, org.kind, org.jurisdiction]);
    const orgId = o.rows[0].id as string;
    await db.query("insert into public.memberships (organization_id, user_id, role, title) values ($1,$2,'owner','Founder')", [orgId, userId]);
    await db.query(
      `insert into public.subscriptions (organization_id, plan, status, seats, billing_interval, amount_minor, currency, provider, provider_customer_ref, current_period_end)
       values ($1,'starter','trialing',3,'year',480000,'EUR','stripe_mock',$2, now() + interval '30 days')`,
      [orgId, `cus_sim_${randomBytes(6).toString("hex")}`]);
    await db.query("select public._audit_internal(null, $1, 'system', 'organization.created', 'organization', $1, $2, null)",
      [orgId, JSON.stringify({ name: org.name, kind: org.kind })]);
    return orgId;
  });
}

export async function listMembers(userId: string, orgId: string) {
  return withUser(userId, async (db) => {
    const r = await db.query(
      `select m.id, m.role, m.title, m.created_at, u.full_name, u.email, u.id as user_id
         from public.memberships m join public.users u on u.id = m.user_id
        where m.organization_id = $1 order by array_position(array['owner','admin','member','viewer'], m.role), u.full_name`, [orgId]);
    return r.rows.map((x) => ({ id: x.id as string, userId: x.user_id as string, role: x.role as string, title: x.title as string, fullName: x.full_name as string, email: x.email as string, since: x.created_at as string }));
  });
}

export async function addMember(userId: string, orgId: string, email: string, role: string, title: string) {
  const p = z.object({ email: z.string().email(), role: z.enum(["admin", "member", "viewer"]), title: z.string().max(120) }).parse({ email, role, title });
  return withUser(userId, async (db) => {
    const r = await db.query("select public.add_member_by_email($1,$2,$3,$4) as id", [orgId, p.email, p.role, p.title]);
    return { added: !!r.rows[0]?.id };
  });
}

export async function changeMemberRole(userId: string, orgId: string, membershipId: string, role: string) {
  const r0 = z.enum(["owner", "admin", "member", "viewer"]).parse(role);
  return withUser(userId, async (db) => {
    const r = await db.query("update public.memberships set role = $1 where id = $2 and organization_id = $3 returning id", [r0, membershipId, orgId]);
    if (!r.rows[0]) fail("FORBIDDEN", "Only organization admins can change roles.");
    await db.query("select public.append_audit_event(null, $1, 'membership.role_changed', 'membership', $2, $3, null)", [orgId, membershipId, JSON.stringify({ role: r0 })]);
  });
}

export async function removeMember(userId: string, orgId: string, membershipId: string) {
  return withUser(userId, async (db) => {
    const r = await db.query("delete from public.memberships where id = $1 and organization_id = $2 returning id", [membershipId, orgId]);
    if (!r.rows[0]) fail("FORBIDDEN", "Only organization admins can remove other members.");
    await db.query("select public.append_audit_event(null, $1, 'membership.removed', 'membership', $2, '{}'::jsonb, null)", [orgId, membershipId]);
  });
}
