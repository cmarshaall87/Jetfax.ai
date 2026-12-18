import * as React from "react";
import { cn } from "@/lib/utils";

export const Separator = ({ className }: { className?: string }) => <div role="separator" className={cn("h-px w-full bg-border", className)} />;

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-ivory-200", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-400 transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Alert({ variant = "info", title, children, className }: { variant?: "info" | "warning" | "danger" | "success"; title?: string; children?: React.ReactNode; className?: string }) {
  const styles = {
    info: "border-navy-600/20 bg-navy-100/60 text-navy-800",
    warning: "border-gold-400/50 bg-ivory-200/70 text-gold-700",
    danger: "border-claret-600/30 bg-claret-100 text-claret-600",
    success: "border-sage-500/30 bg-sage-100 text-sage-500",
  }[variant];
  return (
    <div role={variant === "danger" ? "alert" : "status"} className={cn("rounded-md border px-4 py-3 text-sm", styles, className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed bg-ivory-50 px-6 py-10 text-center">
      <p className="font-serif text-base text-navy-900">{title}</p>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
