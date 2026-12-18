/** Domain errors. Database SQLSTATEs CL001–CL014 map onto these codes. */
export type DomainErrorCode =
  | "CONDITIONS_OUTSTANDING" | "APPROVALS_INCOMPLETE" | "PARTNER_CONFIRMATION_MISSING" | "LOCKED"
  | "IMMUTABLE" | "TERMS_LOCKED" | "FORBIDDEN" | "INVALID_TRANSITION" | "CONDITION_NOT_ELIGIBLE"
  | "APPROVAL_INVALID" | "APPEND_ONLY" | "FX_QUOTE_INVALID" | "MEMBERSHIP_RULE" | "INCONSISTENT"
  | "CONFLICT" | "NOT_FOUND" | "VALIDATION" | "DUPLICATE" | "RATE_LIMITED" | "UNAUTHENTICATED";

export class DomainError extends Error {
  constructor(public readonly code: DomainErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
  }
}

const SQLSTATE_MAP: Record<string, DomainErrorCode> = {
  CL001: "CONDITIONS_OUTSTANDING", CL002: "APPROVALS_INCOMPLETE", CL003: "PARTNER_CONFIRMATION_MISSING",
  CL004: "LOCKED", CL005: "IMMUTABLE", CL006: "TERMS_LOCKED", CL007: "FORBIDDEN", CL008: "INVALID_TRANSITION",
  CL009: "CONDITION_NOT_ELIGIBLE", CL010: "APPROVAL_INVALID", CL011: "APPEND_ONLY", CL012: "FX_QUOTE_INVALID",
  CL013: "MEMBERSHIP_RULE", CL014: "INCONSISTENT",
  "42501": "FORBIDDEN", // insufficient_privilege / RLS violation
  "23505": "DUPLICATE", // unique_violation
  "23514": "VALIDATION", // check_violation
};

/** Translate a pg error into a DomainError (or return undefined for unexpected errors). */
export function fromDatabaseError(err: unknown): DomainError | undefined {
  if (!err || typeof err !== "object" || !("code" in err)) return undefined;
  const code = String((err as { code: unknown }).code);
  const mapped = SQLSTATE_MAP[code];
  if (!mapped) return undefined;
  const raw = "message" in err ? String((err as { message: unknown }).message) : "operation rejected";
  const message = code === "42501" ? "You are not authorized to perform this action." :
    code === "23505" ? "This action was already recorded." :
    code === "23514" ? "The submitted values are not valid." : raw;
  return new DomainError(mapped, message);
}
