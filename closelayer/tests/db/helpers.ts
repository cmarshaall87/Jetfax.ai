import { execFileSync } from "node:child_process";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { adminQuery, withUser } from "@/server/db/pool";
import { getClosingRoom } from "@/server/services/transactions";

/** Fixed ids from scripts/seed.mjs. */
export const U = {
  buyer: "b0000000-0000-4000-8000-000000000001", buyerViewer: "b0000000-0000-4000-8000-000000000002",
  seller: "b0000000-0000-4000-8000-000000000003", buyerBroker: "b0000000-0000-4000-8000-000000000004",
  sellerBroker: "b0000000-0000-4000-8000-000000000005", buyerCounsel: "b0000000-0000-4000-8000-000000000006",
  sellerCounsel: "b0000000-0000-4000-8000-000000000007", escrow: "b0000000-0000-4000-8000-000000000008",
  outsider: "b0000000-0000-4000-8000-000000000009",
} as const;
export const ORG = { buyer: "a0000000-0000-4000-8000-000000000001", seller: "a0000000-0000-4000-8000-000000000002", outsider: "a0000000-0000-4000-8000-000000000008" };
export const TX = { aur: "d0000000-0000-4000-8000-000000000001", alt: "d0000000-0000-4000-8000-000000000002", sol: "d0000000-0000-4000-8000-000000000003" };

/** Drops and recreates the dedicated TEST database, then migrates and seeds it. */
export function resetTestDatabase() {
  const url = new URL(process.env.DATABASE_URL!);
  if (!url.pathname.endsWith("_test")) throw new Error("DB tests only run against a *_test database");
  execFileSync(process.execPath, [path.resolve("scripts/db.mjs"), "reset"], { env: process.env, stdio: "pipe" });
}

export const key = () => randomUUID();
export const pdf = (label: string) => ({ name: `${label}.pdf`, type: "application/pdf", bytes: new TextEncoder().encode(`%PDF-1.4\n% fictional test document: ${label}\n%%EOF\n`) });

export async function room(userId: string, txId = TX.aur) { return getClosingRoom(userId, txId); }
export async function condition(userId: string, code: string, txId = TX.aur) {
  const r = await room(userId, txId);
  const c = r.conditions.find((x) => x.code === code);
  if (!c) throw new Error(`condition ${code} not found`);
  return c;
}
export async function txRow(txId = TX.aur) {
  return adminQuery(async (db) => (await db.query("select status, version, approval_epoch from public.transactions where id = $1", [txId])).rows[0]);
}
export async function asUser<T>(userId: string, sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number }> {
  return withUser(userId, async (db) => { const r = await db.query(sql, params); return { rows: r.rows as T[], rowCount: r.rowCount ?? 0 }; });
}
