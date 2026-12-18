import "server-only";
import { headers } from "next/headers";
import { DomainError } from "@/core/engine/errors";
import { limiter, RULES } from "./rate-limit";

export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  return (fwd?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown").slice(0, 64);
}

export function enforceRateLimit(rule: keyof typeof RULES, key: string) {
  const r = limiter(rule).consume(`${rule}:${key}`);
  if (!r.allowed) {
    throw new DomainError("RATE_LIMITED", `Too many requests. Try again in ${Math.ceil(r.retryAfterMs / 1000)}s.`);
  }
}
