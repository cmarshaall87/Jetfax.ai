import "server-only";
import { z } from "zod";
import { canRecordApproval } from "@/core/authz/policy";
import { withUser } from "../db/pool";
import { loadTxActor, orgForPartyRole } from "./context";
import { fail } from "./result";
import { loadTransaction } from "./transactions";

export const approvalSchema = z.object({
  transactionId: z.string().uuid(),
  kind: z.enum(["legal_authorization", "release_consent"]),
  partyRole: z.enum(["buyer", "seller", "buyer_counsel", "seller_counsel"]),
  decision: z.enum(["approve", "revoke"]),
  /** the approval epoch the user reviewed; protects against approving changed terms */
  reviewedEpoch: z.coerce.number().int().min(1),
  statement: z.string().trim().max(1000).default(""),
});

/**
 * Record a party approval. Approvals are append-only records bound to the
 * transaction's current approval epoch. They are SEPARATE from closing
 * conditions and from partner settlement confirmations.
 */
export async function recordApproval(userId: string, input: z.input<typeof approvalSchema>): Promise<{ duplicate: boolean }> {
  const p = approvalSchema.parse(input);
  return withUser(userId, async (db) => {
    const tx = await loadTransaction(db, p.transactionId);
    const actor = await loadTxActor(db, p.transactionId, userId);
    const d = canRecordApproval(actor, p.kind, p.partyRole);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    if (p.reviewedEpoch !== tx.approvalEpoch) {
      fail("APPROVAL_INVALID", "The closing terms changed after you reviewed them, so that approval would be stale. Review the current conditions and schedule, then approve again.");
    }
    const orgId = await orgForPartyRole(db, p.transactionId, p.partyRole);
    if (!orgId) fail("FORBIDDEN", "You do not act for that party.");
    if (p.decision === "approve") {
      const latest = await db.query(
        `select decision from public.approval_records where transaction_id = $1 and kind = $2 and party_role = $3 and approval_epoch = $4
          order by created_at desc limit 1`, [p.transactionId, p.kind, p.partyRole, tx.approvalEpoch]);
      if (latest.rows[0]?.decision === "approve") return { duplicate: true };
    }
    await db.query(
      `insert into public.approval_records (transaction_id, kind, party_role, organization_id, decided_by, decision, approval_epoch, statement)
       values ($1,$2,$3,$4,auth.uid(),$5,$6,$7)`,
      [p.transactionId, p.kind, p.partyRole, orgId, p.decision, tx.approvalEpoch, p.statement]);
    return { duplicate: false };
  });
}
