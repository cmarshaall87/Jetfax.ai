/**
 * Validates a post-sign-in return path. Only same-origin paths under /app are
 * allowed (no scheme, no protocol-relative "//", no traversal, no backslashes),
 * preventing open redirects.
 */
const NEXT_RE = /^\/app(?:\/[A-Za-z0-9_\-/]*)?(?:\?[A-Za-z0-9_\-=&%.]*)?$/;

export function safeNext(value: unknown): string {
  if (typeof value !== "string" || value.length > 512) return "/app";
  if (!NEXT_RE.test(value) || value.includes("//") || value.includes("..")) return "/app";
  return value;
}
