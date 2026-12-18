import { ArrowRight, Lock, PhoneCall, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ClosingTracker } from "@/components/app/closing-tracker";
import { Money } from "@/components/app/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { NextStep, TrackerStep } from "@/core/engine/tracker";

/**
 * The buyer's / seller's view: one status, their next step, the key numbers
 * and the safety rules. No banking jargon; the full workspace stays one click away.
 */
export function PrincipalView({ txId, roleLabel, steps, next, priceMinor, depositMinor, dueMinor, currency, brokerName }: {
  txId: string; roleLabel: string; steps: TrackerStep[]; next: NextStep[]; priceMinor: number; depositMinor: number; dueMinor: number; currency: string; brokerName: string | null;
}) {
  const current = steps.find((s) => s.state === "current");
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <Card className="border-gold-400/60">
          <CardHeader>
            <p className="eyebrow">You are the {roleLabel}</p>
            <CardTitle className="text-2xl">{next.length > 0 ? "Your next step" : current ? "Nothing needed from you right now" : "Your closing is complete"}</CardTitle>
            <CardDescription>{next.length > 0 ? "Only the actions that need you are shown here." : current ? `We are waiting on: ${current.label.toLowerCase()}. You will see it update here.` : "Settlement has been confirmed by the escrow provider."}</CardDescription>
          </CardHeader>
          {next.length > 0 && (
            <CardContent>
              <ul className="space-y-2" aria-label="Your next steps">
                {next.map((n) => (
                  <li key={n.key} className="flex items-center justify-between gap-3 rounded-md border bg-ivory-50 p-3" data-next-step>
                    <div className="min-w-0"><p className="font-medium text-navy-900">{n.label}</p><p className="text-xs text-muted-foreground">{n.detail}</p></div>
                    <Button asChild size="sm"><Link href={`/app/transactions/${txId}/${n.href}`}>Open <ArrowRight /></Link></Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          )}
        </Card>
        <Card>
          <CardHeader><CardTitle>Closing progress</CardTitle><CardDescription>Like tracking a delivery. Money steps only complete when the independent escrow provider confirms them.</CardDescription></CardHeader>
          <CardContent><ClosingTracker steps={steps} /></CardContent>
        </Card>
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>The numbers</CardTitle></CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Purchase price</dt><dd className="font-medium tabular-nums"><Money minor={priceMinor} currency={currency} /></dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Deposit</dt><dd className="tabular-nums"><Money minor={depositMinor} currency={currency} /></dd></div>
              <div className="flex justify-between border-t pt-2"><dt className="text-muted-foreground">Balance due at closing (buyer)</dt><dd className="font-medium tabular-nums"><Money minor={dueMinor} currency={currency} /></dd></div>
              <div className="flex justify-between border-t pt-2" data-principal-fee><dt className="text-muted-foreground">CloseLayer fee to you</dt><dd className="tabular-nums">None — paid by the broker at closing</dd></div>
            </dl>
            <Button asChild variant="outline" size="sm" className="mt-4 w-full"><Link href={`/app/transactions/${txId}/settlement`}>See the full closing statement</Link></Button>
          </CardContent>
        </Card>
        <Card className="bg-navy-900 text-ivory-100">
          <CardHeader><CardTitle className="text-ivory-50">Your money stays protected</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm text-ivory-200/90">
            <p className="flex gap-2"><Lock className="mt-0.5 size-4 shrink-0 text-gold-400" />Funds go only to the independent escrow provider — never to CloseLayer{brokerName ? `, ${brokerName}` : ""} or the other party.</p>
            <p className="flex gap-2"><PhoneCall className="mt-0.5 size-4 shrink-0 text-gold-400" />Confirm bank details directly with the escrow provider by phone. CloseLayer never sends bank details, and nobody should change them by email.</p>
            <p className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-400" />Money is released only when the agreed conditions are met and both sides have approved — by the escrow provider, not by software.</p>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground"><Link className="underline" href={`/app/transactions/${txId}/documents`}>Documents</Link> · <Link className="underline" href={`/app/transactions/${txId}/conditions`}>Full checklist</Link> · <Link className="underline" href={`/app/transactions/${txId}/audit`}>Activity record</Link></p>
      </div>
    </div>
  );
}
