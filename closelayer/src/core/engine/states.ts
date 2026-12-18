import type { PartyRole, TxStatus } from "../types";

/**
 * Transaction state machine. Mirrors the database trigger `_tx_before_update`
 * (the database remains the final authority; this module provides UX and
 * early, explainable rejections).
 */
export const TRANSITIONS: Record<TxStatus, readonly TxStatus[]> = {
  draft: ["active", "cancelled"],
  active: ["ready_to_close", "on_hold", "cancelled"],
  ready_to_close: ["authorized", "active", "on_hold", "cancelled"],
  authorized: ["settlement_confirmed", "ready_to_close", "active", "on_hold"],
  on_hold: ["active", "cancelled"],
  settlement_confirmed: ["closed"],
  closed: [],
  cancelled: [],
};

/** Party roles allowed to request a move INTO a status. `settlement_confirmed` is partner-only. */
export const TRANSITION_ROLES: Record<TxStatus, readonly PartyRole[]> = {
  draft: [],
  active: ["buyer", "seller", "buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel"],
  ready_to_close: ["buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel"],
  authorized: ["buyer_counsel", "seller_counsel"],
  on_hold: ["buyer_broker", "seller_broker", "buyer_counsel", "seller_counsel"],
  cancelled: ["buyer", "seller", "buyer_counsel", "seller_counsel"],
  settlement_confirmed: [],
  closed: ["buyer_counsel", "seller_counsel"],
};

export const STATUS_LABEL: Record<TxStatus, string> = {
  draft: "Draft",
  active: "Due diligence",
  ready_to_close: "Ready to close",
  authorized: "Authorized",
  settlement_confirmed: "Settlement confirmed",
  closed: "Closed",
  on_hold: "On hold",
  cancelled: "Cancelled",
};

/** The happy-path lifecycle for progress display. */
export const LIFECYCLE: readonly TxStatus[] = ["draft", "active", "ready_to_close", "authorized", "settlement_confirmed", "closed"];

export const LOCKED_STATUSES: readonly TxStatus[] = ["settlement_confirmed", "closed", "cancelled"];

export function isTransitionAllowed(from: TxStatus, to: TxStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isLocked(status: TxStatus): boolean {
  return LOCKED_STATUSES.includes(status);
}
