import { FlaskConical } from "lucide-react";

export function SimulationBanner() {
  return (
    <div className="flex items-center justify-center gap-2 bg-gold-500 px-4 py-1.5 text-center text-[12px] font-medium text-navy-950" role="note">
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span>
        <strong>Prototype — simulation mode.</strong> Fictional parties and data only. No real funds, payments, custody or legal effect. Not production-ready, regulated or certified.
      </span>
    </div>
  );
}
