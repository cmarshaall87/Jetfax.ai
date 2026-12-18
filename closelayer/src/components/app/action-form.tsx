"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FormState = { ok: boolean; message?: string; error?: string } | null;
type Action = (prev: FormState, data: FormData) => Promise<FormState>;

/**
 * Progressive-enhancement form for server actions: shows pending state and the
 * server's validated success / error message. Server actions re-check auth,
 * rate limits and authorization on every submission.
 */
export function ActionForm({ action, children, className, resetOnSuccess = false, compact = false }: {
  action: Action; children: React.ReactNode; className?: string; resetOnSuccess?: boolean; compact?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state && (
        <p role={state.ok ? "status" : "alert"} className={cn("mt-2 text-xs", compact && "mt-1", state.ok ? "text-sage-500" : "text-claret-600")}>
          {state.ok ? state.message ?? "Saved." : state.error}
        </p>
      )}
    </form>
  );
}

export function SubmitButton({ children, className, ...props }: ButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} className={className} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}
