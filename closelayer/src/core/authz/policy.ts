import { TRANSITION_ROLES, isTransitionAllowed } from "../engine/states";
import type { ApprovalRecord, ClosingCondition, PartyRole, TxStatus } from "../types";

/**
 * Application-level authorization policy for transaction operations.
 * This mirrors the database RLS policies and triggers and runs BEFORE any
 * write, so users get a clear explanation. The database enforces the same
 * rules again and is the final authority.
 */
export interface TxActor {
  userId: string;
  /** party roles held through ACTING memberships (owner/admin/member) */
  actingRoles: PartyRole[];
  /** party roles held through any membership including viewer */
  viewRoles: PartyRole[];
  isCreatorOrgMember: boolean;
  isCreatorOrgActor: boolean;
  isCreatorOrgAdmin: boolean;
}

export type Decision = { allowed: true } | { allowed: false; reason: string };
const allow: Decision = { allowed: true };
const deny = (reason: string): Decision => ({ allowed: false, reason });

const COUNSEL: PartyRole[] = ["buyer_counsel", "seller_counsel"];
const BROKERS: PartyRole[] = ["buyer_broker", "seller_broker"];
const ACTING_PARTIES: PartyRole[] = ["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel", "escrow_agent"];

function hasAny(actor: TxActor, roles: readonly PartyRole[]) {
  return actor.actingRoles.some((r) => roles.includes(r));
}

export function canView(actor: TxActor): Decision {
  return actor.viewRoles.length > 0 || actor.isCreatorOrgMember ? allow : deny("You are not a participant in this transaction.");
}

export function canAct(actor: TxActor): Decision {
  if (hasAny(actor, ACTING_PARTIES) || actor.isCreatorOrgActor) return allow;
  if (actor.viewRoles.length) return deny("Your membership is read-only for this transaction.");
  return deny("You are not a participant in this transaction.");
}

export function canTransition(actor: TxActor, from: TxStatus, to: TxStatus): Decision {
  if (!isTransitionAllowed(from, to)) return deny(`Cannot move from ${from} to ${to}.`);
  if (to === "settlement_confirmed") return deny("Settlement can only be confirmed by an escrow partner confirmation record.");
  return hasAny(actor, TRANSITION_ROLES[to]) ? allow : deny(`Your party role cannot move the transaction to ${to.replace(/_/g, " ")}.`);
}

export function canResolveCondition(actor: TxActor, c: Pick<ClosingCondition, "responsiblePartyRole">, target: "satisfied" | "waived" | "open" | "failed"): Decision {
  if (target === "waived") return hasAny(actor, COUNSEL) ? allow : deny("Only counsel may waive a closing condition.");
  return hasAny(actor, [c.responsiblePartyRole, ...COUNSEL]) ? allow
    : deny(`Only the ${c.responsiblePartyRole.replace(/_/g, " ")} or counsel can update this condition.`);
}

export function canAddCondition(actor: TxActor): Decision {
  return hasAny(actor, [...BROKERS, ...COUNSEL]) ? allow : deny("Only brokers and counsel can add closing conditions.");
}

export function canRecordApproval(actor: TxActor, kind: ApprovalRecord["kind"], partyRole: ApprovalRecord["partyRole"]): Decision {
  if (kind === "legal_authorization" && !COUNSEL.includes(partyRole)) return deny("Legal authorization is given by counsel.");
  if (kind === "release_consent" && !["buyer", "seller"].includes(partyRole)) return deny("Release consent is given by the principals.");
  return actor.actingRoles.includes(partyRole) ? allow : deny(`You do not act as ${partyRole.replace(/_/g, " ")} on this transaction.`);
}

export const canUploadDocument = canAct;
export const canReviewDocument = canAct;
export const canRequestPartnerStatus = canAct;

export function canRequestFx(actor: TxActor): Decision {
  return hasAny(actor, ["buyer", "buyer_counsel", "buyer_broker"]) ? allow : deny("FX quotes are requested by the buyer side.");
}
export function canAcceptFx(actor: TxActor): Decision {
  return hasAny(actor, ["buyer", "buyer_counsel"]) ? allow : deny("Only the buyer or buyer counsel can accept an FX quote.");
}
export function canEditSettlement(actor: TxActor): Decision {
  return hasAny(actor, COUNSEL) ? allow : deny("Only counsel can edit the settlement schedule.");
}
/** Brokers may document their own commission lines; every other line belongs to counsel. */
export function canEditSettlementItem(actor: TxActor, category: string): Decision {
  if (hasAny(actor, COUNSEL)) return allow;
  if (category === "commission" && hasAny(actor, BROKERS)) return allow;
  return deny("Only counsel can edit this line; brokers can document commission lines.");
}
/** Only a broker on the deal can consent to the closing fee being paid from their commission. */
export function canConsentToClosingFee(actor: TxActor): Decision {
  return hasAny(actor, BROKERS) ? allow : deny("Only a broker on this transaction can consent to the closing fee.");
}
export function canManageParticipants(actor: TxActor): Decision {
  return hasAny(actor, [...BROKERS, ...COUNSEL]) || actor.isCreatorOrgActor ? allow : deny("Only brokers, counsel or the creating organization can add participants.");
}
export function canRequestVerification(actor: TxActor): Decision {
  return hasAny(actor, [...BROKERS, ...COUNSEL]) ? allow : deny("Only brokers and counsel can request partner verifications.");
}
export function canSubmitAuthorizations(actor: TxActor): Decision {
  return hasAny(actor, [...COUNSEL, "escrow_agent"]) ? allow : deny("Only counsel or the escrow agent can present authorizations to the escrow partner.");
}
