import { createHmac, timingSafeEqual } from "node:crypto";

/** HMAC-SHA256 signing for the SIMULATED partner webhook endpoint. */
export function signPartnerPayload(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export function verifyPartnerSignature(secret: string, timestamp: string, body: string, signature: string, toleranceSec = 300, nowMs = Date.now()): boolean {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > toleranceSec) return false;
  const expected = Buffer.from(signPartnerPayload(secret, timestamp, body), "hex");
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
