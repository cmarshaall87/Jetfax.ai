/**
 * Rate-limiting architecture.
 * `RateLimiter` is an interface so a distributed store (e.g. Redis / Upstash /
 * a Postgres table) can replace the in-memory implementation. The in-memory
 * limiter is per-process: on serverless platforms with many instances it is
 * best-effort only (documented in README → Security limitations).
 */
export interface RateLimitResult { allowed: boolean; remaining: number; retryAfterMs: number }
export interface RateLimiter { consume(key: string, cost?: number): RateLimitResult }

export interface RateLimitRule { limit: number; windowMs: number }

export class MemoryRateLimiter implements RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private rule: RateLimitRule, private now: () => number = () => Date.now()) {}

  consume(key: string, cost = 1): RateLimitResult {
    const t = this.now();
    const windowStart = t - this.rule.windowMs;
    const list = (this.hits.get(key) ?? []).filter((x) => x > windowStart);
    if (list.length + cost > this.rule.limit) {
      this.hits.set(key, list);
      const oldest = list[0] ?? t;
      return { allowed: false, remaining: 0, retryAfterMs: Math.max(0, oldest + this.rule.windowMs - t) };
    }
    for (let i = 0; i < cost; i++) list.push(t);
    this.hits.set(key, list);
    if (this.hits.size > 50_000) this.gc(windowStart);
    return { allowed: true, remaining: this.rule.limit - list.length, retryAfterMs: 0 };
  }

  private gc(windowStart: number) {
    for (const [k, v] of this.hits) if (!v.some((x) => x > windowStart)) this.hits.delete(k);
  }
}

export const RULES = {
  login: { limit: 8, windowMs: 10 * 60_000 },
  register: { limit: 5, windowMs: 60 * 60_000 },
  mutation: { limit: 120, windowMs: 60_000 },
  upload: { limit: 30, windowMs: 10 * 60_000 },
  documentAccess: { limit: 60, windowMs: 60_000 },
  partnerSimulation: { limit: 40, windowMs: 60_000 },
  webhook: { limit: 300, windowMs: 60_000 },
} satisfies Record<string, RateLimitRule>;

type RuleName = keyof typeof RULES;
const g = globalThis as unknown as { __clLimiters?: Map<RuleName, RateLimiter> };

export function limiter(name: RuleName): RateLimiter {
  g.__clLimiters ??= new Map();
  let l = g.__clLimiters.get(name);
  if (!l) { l = new MemoryRateLimiter(RULES[name]); g.__clLimiters.set(name, l); }
  return l;
}
