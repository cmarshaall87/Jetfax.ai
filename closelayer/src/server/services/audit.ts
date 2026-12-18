import "server-only";
import { withUser } from "../db/pool";
import { mapAudit } from "../db/mappers";

export async function listRecentAudit(userId: string, limit = 25) {
  return withUser(userId, async (db) => {
    const r = await db.query(
      `select e.*, u.full_name as actor_name, t.reference as tx_reference from public.audit_events e
         left join public.users u on u.id = e.actor_user_id left join public.transactions t on t.id = e.transaction_id
        order by e.seq desc limit $1`, [limit]);
    return r.rows.map((x) => ({ ...mapAudit(x), txReference: x.tx_reference as string | null }));
  });
}

export async function verifyAuditChain(userId: string) {
  return withUser(userId, async (db) => {
    const r = await db.query("select * from public.verify_audit_chain()");
    return { ok: r.rows[0].ok as boolean, checked: r.rows[0].events_checked as number, firstBroken: r.rows[0].first_broken_seq as number | null };
  });
}
