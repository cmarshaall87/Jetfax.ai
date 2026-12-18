import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-navy-900 text-ivory-100",
        outline: "border-border text-foreground bg-card",
        gold: "border-gold-300 bg-gold-300/25 text-gold-700",
        success: "border-sage-500/30 bg-sage-100 text-sage-500",
        warning: "border-gold-400/40 bg-ivory-200 text-gold-700",
        danger: "border-claret-600/30 bg-claret-100 text-claret-600",
        muted: "border-transparent bg-muted text-muted-foreground",
        info: "border-navy-600/20 bg-navy-100 text-navy-700",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
