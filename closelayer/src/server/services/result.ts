import "server-only";
import { DomainError, fromDatabaseError, type DomainErrorCode } from "@/core/engine/errors";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; code: DomainErrorCode | "INTERNAL" };

/** Run a service operation and convert failures into a safe, user-facing result. */
export async function run<T>(fn: () => Promise<{ message?: string; data?: T } | void>): Promise<ActionResult<T>> {
  try {
    const r = (await fn()) ?? {};
    return { ok: true, ...r };
  } catch (e) {
    const d = e instanceof DomainError ? e : fromDatabaseError(e);
    if (d) return { ok: false, error: d.message, code: d.code };
    // Unexpected: log server-side only; never leak internals to the client.
    console.error("[closelayer] unexpected error", e);
    return { ok: false, error: "Something went wrong. The action was not completed.", code: "INTERNAL" };
  }
}

export function fail(code: DomainErrorCode, message: string): never {
  throw new DomainError(code, message);
}
