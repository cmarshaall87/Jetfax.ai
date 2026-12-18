import { createHash } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

/** Derive a purpose-bound HMAC key from the master secret. */
export function deriveKey(secret: string, purpose: string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(`closelayer:${purpose}:${secret}`).digest());
}

export async function signToken(secret: string, purpose: string, claims: Record<string, unknown>, ttlSeconds: number): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setAudience(purpose)
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(deriveKey(secret, purpose));
}

export async function verifyToken<T extends Record<string, unknown>>(secret: string, purpose: string, token: string): Promise<T | null> {
  try {
    const { payload } = await jwtVerify(token, deriveKey(secret, purpose), { audience: purpose, algorithms: ["HS256"] });
    return payload as T;
  } catch {
    return null;
  }
}
