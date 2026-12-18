import { createHash, randomUUID } from "node:crypto";

export const simId = (prefix: string) => `${prefix}_sim_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
export const now = () => new Date().toISOString();
/** Deterministic short reference from inputs (for stable demo references). */
export const stableRef = (prefix: string, ...parts: (string | number)[]) =>
  `${prefix}-SIM-${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 10).toUpperCase()}`;
