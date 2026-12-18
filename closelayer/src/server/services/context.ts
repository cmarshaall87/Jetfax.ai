import "server-only";
import { cache } from "react";
import type { TxActor } from "@/core/authz/policy";
import type { MembershipRole, PartyRole } from "@/core/types";
import { requireUser, type SessionUser } from "../auth/session";
import { withUser, type Db } from "../db/pool";

export interface OrgMembership {
  orgId: string; orgName: string; orgSlug: string; orgKind: string; jurisdiction: string; role: MembershipRole; title: string;
}
export interface ActorContext { user: SessionUser; memberships: OrgMembership[] }

export const getActorContext = cache(async (): Promise<ActorContext> => {
  const user = await requireUser();
  const r = await withUser(user.id, (db) => db.query(
    `select m.organization_id, m.role, m.title, o.name, o.slug, o.kind, o.jurisdiction
       from public.memberships m join public.organizations o on o.id = m.organization_id
      where m.user_id = auth.uid() order by o.name`));
  return {
    user,
    memberships: r.rows.map((x) => ({ orgId: x.organization_id, orgName: x.name, orgSlug: x.slug, orgKind: x.kind, jurisdiction: x.jurisdiction, role: x.role, title: x.title })),
  };
});

export type Portal = "principal" | "broker" | "counsel" | "partner" | "administrator";
export const PORTAL_LABEL: Record<Portal, string> = {
  principal: "Principal portal", broker: "Broker portal", counsel: "Counsel portal", partner: "Partner portal", administrator: "Administrator",
};

export function portalFor(m: OrgMembership | undefined): Portal {
  if (!m) return "principal";
  if (m.orgKind === "brokerage") return "broker";
  if (m.orgKind === "law_firm") return "counsel";
  if (m.orgKind === "escrow_partner" || m.orgKind === "financial_institution") return "partner";
  return "principal";
}

/** Load the caller's relationship to a transaction (RLS-scoped). */
export async function loadTxActor(db: Db, txId: string, userId: string): Promise<TxActor> {
  const r = await db.query(
    `select p.party_role, m.role
       from public.transaction_participants p
       join public.memberships m on m.organization_id = p.organization_id and m.user_id = auth.uid()
      where p.transaction_id = $1`, [txId]);
  const c = await db.query(
    `select m.role from public.transactions t
       join public.memberships m on m.organization_id = t.created_by_org_id and m.user_id = auth.uid()
      where t.id = $1`, [txId]);
  const creatorRole: string | undefined = c.rows[0]?.role;
  return {
    userId,
    viewRoles: [...new Set(r.rows.map((x) => x.party_role as PartyRole))],
    actingRoles: [...new Set(r.rows.filter((x) => x.role !== "viewer").map((x) => x.party_role as PartyRole))],
    isCreatorOrgMember: !!creatorRole,
    isCreatorOrgActor: !!creatorRole && creatorRole !== "viewer",
    isCreatorOrgAdmin: creatorRole === "owner" || creatorRole === "admin",
  };
}

/** The organization through which the caller acts in a given party role. */
export async function orgForPartyRole(db: Db, txId: string, partyRole: PartyRole): Promise<string | null> {
  const r = await db.query(
    `select p.organization_id from public.transaction_participants p
       join public.memberships m on m.organization_id = p.organization_id and m.user_id = auth.uid()
      where p.transaction_id = $1 and p.party_role = $2 and m.role in ('owner','admin','member') limit 1`, [txId, partyRole]);
  return r.rows[0]?.organization_id ?? null;
}
