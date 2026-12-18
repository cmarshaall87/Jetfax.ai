import { formatMoney } from "@/core/money";
import { cn } from "@/lib/utils";

export function Money({ minor, currency, compact, className }: { minor: number; currency: string; compact?: boolean; className?: string }) {
  return <span className={cn("tabular whitespace-nowrap", className)}>{formatMoney(minor, currency, { compact })}</span>;
}
