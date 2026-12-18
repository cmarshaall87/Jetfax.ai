"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One-time links returned by an action (e.g. invitation links). Shown once; never stored in plain text. */
export interface ActionLink { label: string; path: string }
export type FormState = { ok: boolean; message?: string; error?: string; links?: ActionLink[] } | null;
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
      {state?.ok && state.links && state.links.length > 0 && <LinkList links={state.links} />}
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

function LinkList({ links }: { links: ActionLink[] }) {
  const invites = links.filter((l) => l.path.startsWith("/app/invitations/"));
  const nav = links.filter((l) => !l.path.startsWith("/app/invitations/"));
  return (
    <ul className="mt-3 space-y-2" aria-label="Invitation links">
      {invites.map((l) => <LinkRow key={l.path} link={l} />)}
      {nav.map((l) => <li key={l.path}><Button asChild size="sm"><a href={l.path}>{l.label}</a></Button></li>)}
      {invites.length > 0 && <li className="text-[11px] text-muted-foreground">Shown once. Send each link to that person directly — this prototype sends no email. Links expire after 14 days and only work for the invited email address.</li>}
    </ul>
  );
}

function LinkRow({ link }: { link: ActionLink }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? link.path : `${window.location.origin}${link.path}`;
  return (
    <li className="rounded-md border bg-ivory-50 p-2">
      <p className="text-xs font-medium text-navy-900">{link.label}</p>
      <div className="mt-1 flex gap-2">
        <input readOnly value={url} aria-label={`Link for ${link.label}`} data-invite-link className="h-8 min-w-0 flex-1 rounded border bg-card px-2 font-mono text-[11px]" onFocus={(e) => e.currentTarget.select()} />
        <Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard?.writeText(url); setCopied(true); }}>
          {copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </li>
  );
}
