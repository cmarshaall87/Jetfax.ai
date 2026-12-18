import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL } from "@/core/engine/states";
import type { TxStatus } from "@/core/types";
import { humanize } from "@/lib/utils";

const TX_VARIANT: Record<TxStatus, "default" | "outline" | "gold" | "success" | "warning" | "danger" | "muted" | "info"> = {
  draft: "muted", active: "info", ready_to_close: "gold", authorized: "gold", settlement_confirmed: "success",
  closed: "success", on_hold: "warning", cancelled: "danger",
};

export function TxStatusBadge({ status }: { status: TxStatus }) {
  return <Badge variant={TX_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

const GENERIC: Record<string, "success" | "warning" | "danger" | "muted" | "info" | "gold"> = {
  verified: "success", confirmed: "success", satisfied: "success", accepted: "success", active: "success", current: "success", approve: "success",
  waived: "gold", indicative: "info", in_review: "info", under_review: "info", submitted: "info", trialing: "info",
  pending: "warning", open: "warning", missing: "warning", stale: "danger", revoked: "danger", revoke: "danger",
  rejected: "danger", failed: "danger", expired: "danger", past_due: "danger", canceled: "muted", superseded: "muted",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return <Badge variant={GENERIC[status] ?? "outline"}>{label ?? humanize(status)}</Badge>;
}

export function SimBadge() {
  return <Badge variant="gold" title="Simulated data — no real funds, partners or legal effect">SIMULATED</Badge>;
}
