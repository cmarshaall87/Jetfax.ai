import "server-only";
import { Pool, types, type PoolClient } from "pg";
import { env } from "../env";
import { fromDatabaseError } from "@/core/engine/errors";

// int8 -> number (only if it is a safe integer; money is stored in minor units)
types.setTypeParser(20, (v: string) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new Error("bigint value exceeds safe integer range");
  return n;
});
// timestamptz / timestamp -> ISO string (serializable to client components)
types.setTypeParser(1184, (v: string) => new Date(v).toISOString());
types.setTypeParser(1114, (v: string) => new Date(v + "Z").toISOString());
// date -> YYYY-MM-DD string
types.setTypeParser(1082, (v: string) => v);

const g = globalThis as unknown as { __closelayerPool?: Pool };

function pool(): Pool {
  if (!g.__closelayerPool) {
    g.__closelayerPool = new Pool({ connectionString: env().DATABASE_URL, max: 10, idleTimeoutMillis: 30_000 });
  }
  return g.__closelayerPool;
}

export type Db = Pick<PoolClient, "query">;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Run `fn` inside a transaction AS THE END USER: the connection switches to
 * the `authenticated` role and carries the user's JWT claims, exactly as
 * Supabase's PostgREST does. Every query is therefore subject to RLS.
 */
export async function withUser<T>(userId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!UUID_RE.test(userId)) throw new Error("invalid user id");
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)",
      [JSON.stringify({ sub: userId, role: "authenticated" }), userId]);
    await client.query("set local role authenticated");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback").catch(() => undefined);
    // Database-enforced rules (RLS, gates, CL0xx SQLSTATEs) surface as domain errors.
    throw fromDatabaseError(e) ?? e;
  } finally {
    client.release();
  }
}

/**
 * PRIVILEGED: runs as the connection's owner role and bypasses RLS.
 * Restricted by lint rule to: auth bootstrap, partner-event ingestion and
 * billing ingestion — each of which performs its own authorization first.
 */
export async function adminQuery<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query("select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await g.__closelayerPool?.end();
  g.__closelayerPool = undefined;
}

/** Run queries one at a time: a single pg client must not execute concurrently. */
export async function sequential<const T extends readonly (() => Promise<unknown>)[]>(fns: T): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const out: unknown[] = [];
  for (const f of fns) out.push(await f());
  return out as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}
