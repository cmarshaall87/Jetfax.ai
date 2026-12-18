import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { canManageParticipants } from "@/core/authz/policy";
import { SUPPORTED_CURRENCIES } from "@/core/money";
import { ASSET_CLASSES, PARTY_ROLES } from "@/core/types";
import { getAssetModule } from "@/modules/assets/registry";
import { withUser, type Db } from "../db/pool";
import { loadTxActor } from "./context";
import { fail } from "./result";
import { insertTransaction, loadTransaction } from "./transactions";

/**
 * Invitations: "one deal, one link, one closing".
 * A link token is generated here, shown to the inviter exactly once and
 * stored only as a SHA-256 hash. Accepting requires the link AND being
 * signed in with the invited email address (enforced in the database).
 * No email is sent by this prototype.
 */
const email = z.string().trim().toLowerCase().max(254).email();
const invitableRole = z.enum(PARTY_ROLES).refine((r) => r !== "observer", "choose a role");

export interface IssuedInvitation { id: string; partyRole: string; email: string; path: string }
export interface InvitationRow { id: string; partyRole: string; email: string; status: string; expiresAt: string; createdAt: string; acceptedAt: string | null }

function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token, "utf8").digest("hex") };
}

async function issue(db: Db, txId: string, partyRole: string, to: string): Promise<IssuedInvitation> {
  const id = randomUUID();
  const { token, hash } = newToken();
  await db.query(
    `insert into public.transaction_invitations (id, transaction_id, party_role, email, token_hash, invited_by)
     values ($1,$2,$3,$4,$5,auth.uid())`, [id, txId, partyRole, to, hash]);
  return { id, partyRole, email: to, path: `/app/invitations/${id}?t=${token}` };
}

export async function createInvitation(userId: string, input: { transactionId: string; partyRole: string; email: string }): Promise<IssuedInvitation> {
  const p = z.object({ transactionId: z.string().uuid(), partyRole: invitableRole, email }).parse(input);
  return withUser(userId, async (db) => {
    await loadTransaction(db, p.transactionId);
    const d = canManageParticipants(await loadTxActor(db, p.transactionId, userId));
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    // replacing an open invitation for the same role revokes the old link
    await db.query("update public.transaction_invitations set status = 'revoked' where transaction_id = $1 and party_role = $2 and status = 'pending'",
      [p.transactionId, p.partyRole]);
    return issue(db, p.transactionId, p.partyRole, p.email);
  });
}

export async function revokeInvitation(userId: string, transactionId: string, invitationId: string) {
  return withUser(userId, async (db) => {
    await loadTransaction(db, transactionId);
    const d = canManageParticipants(await loadTxActor(db, transactionId, userId));
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query("update public.transaction_invitations set status = 'revoked' where id = $1 and transaction_id = $2 and status = 'pending' returning id",
      [invitationId, transactionId]);
    if (!r.rows[0]) fail("NOT_FOUND", "No pending invitation to revoke.");
  });
}

export async function listInvitations(db: Db, transactionId: string): Promise<InvitationRow[]> {
  const r = await db.query(
    `select id, party_role, email, status, expires_at, created_at, accepted_at from public.transaction_invitations
      where transaction_id = $1 order by created_at desc`, [transactionId]);
  return r.rows.map((x) => ({ id: x.id, partyRole: x.party_role, email: x.email, status: x.status, expiresAt: x.expires_at, createdAt: x.created_at, acceptedAt: x.accepted_at }));
}

export interface InvitationPreview {
  invitationId: string; transactionId: string; reference: string; title: string; assetClass: string; priceMinor: number; currency: string;
  partyRole: string; invitedByName: string | null; invitedByOrg: string | null; emailMatches: boolean; status: string; expired: boolean; alreadyParticipant: boolean;
}

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);

export async function previewInvitation(userId: string, invitationId: string, token: string): Promise<InvitationPreview | null> {
  if (!z.string().uuid().safeParse(invitationId).success || !tokenSchema.safeParse(token).success) return null;
  return withUser(userId, async (db) => {
    const r = await db.query("select * from public.invitation_preview($1, $2)", [invitationId, token]);
    const x = r.rows[0];
    return x ? {
      invitationId: x.invitation_id, transactionId: x.transaction_id, reference: x.transaction_reference, title: x.transaction_title,
      assetClass: x.asset_class, priceMinor: x.price_minor, currency: x.currency, partyRole: x.party_role, invitedByName: x.invited_by_name,
      invitedByOrg: x.invited_by_org, emailMatches: x.email_matches, status: x.status, expired: x.expired, alreadyParticipant: x.already_participant,
    } : null;
  });
}

export async function acceptInvitation(userId: string, input: { invitationId: string; token: string; organizationId: string }): Promise<string> {
  const p = z.object({ invitationId: z.string().uuid(), token: tokenSchema, organizationId: z.string().uuid() }).parse(input);
  return withUser(userId, async (db) => {
    const r = await db.query("select public.accept_invitation($1, $2, $3) as tx", [p.invitationId, p.token, p.organizationId]);
    return r.rows[0].tx as string;
  });
}

// ---------------------------------------------------------------------------
// Quick start: asset + closing room + invitations in one step
// ---------------------------------------------------------------------------
export const quickStartSchema = z.object({
  organizationId: z.string().uuid(),
  partyRole: z.enum(["seller_broker", "buyer_broker", "seller", "buyer"]),
  assetClass: z.enum(ASSET_CLASSES),
  assetName: z.string().trim().min(2).max(160),
  currency: z.string().refine((c) => SUPPORTED_CURRENCIES.includes(c), "unsupported currency"),
  price: z.string().trim().min(1).max(24),
  buyerEmail: email.optional().or(z.literal("")).transform((v) => v || undefined),
  sellerEmail: email.optional().or(z.literal("")).transform((v) => v || undefined),
  idempotencyKey: z.string().uuid(),
});

export async function quickStartClosing(userId: string, input: z.input<typeof quickStartSchema>): Promise<{ transactionId: string; created: boolean; invitations: IssuedInvitation[] }> {
  const p = quickStartSchema.parse(input);
  if (p.partyRole === "buyer" && p.buyerEmail) fail("VALIDATION", "You are the buyer: leave the buyer email empty.");
  if (p.partyRole === "seller" && p.sellerEmail) fail("VALIDATION", "You are the seller: leave the seller email empty.");
  if (p.buyerEmail && p.buyerEmail === p.sellerEmail) fail("VALIDATION", "Buyer and seller must have different email addresses.");
  const assetModule = getAssetModule(p.assetClass);
  const template = assetModule.templates[0]!;

  return withUser(userId, async (db) => {
    const dup = await db.query("select id from public.transactions where idempotency_key = $1", [p.idempotencyKey]);
    if (dup.rows[0]) return { transactionId: dup.rows[0].id as string, created: false, invitations: [] };

    // The broker's existing records stay the source of truth: identifiers are completed later.
    const assetId = randomUUID();
    await db.query(
      `insert into public.assets (id, owner_org_id, asset_class, name, jurisdiction, identifiers, attributes, created_by)
       values ($1,$2,$3,$4,'','{}','{"identifiers_pending": true}',auth.uid())`,
      [assetId, p.organizationId, p.assetClass, p.assetName]);
    const tx = await insertTransaction(db, {
      organizationId: p.organizationId, assetId, templateKey: template.key, title: `Sale of ${p.assetName}`, currency: p.currency,
      price: p.price, deposit: "", targetClosingDate: "", partyRole: p.partyRole, idempotencyKey: p.idempotencyKey,
    });
    const invitations: IssuedInvitation[] = [];
    if (p.buyerEmail) invitations.push(await issue(db, tx.id, "buyer", p.buyerEmail));
    if (p.sellerEmail) invitations.push(await issue(db, tx.id, "seller", p.sellerEmail));
    return { transactionId: tx.id, created: true, invitations };
  });
}
