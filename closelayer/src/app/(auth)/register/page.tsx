import type { Metadata } from "next";
import Link from "next/link";
import { safeNext } from "@/lib/safe-next";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Input, Label, Select } from "@/components/ui/input";
import { registerAction } from "../actions";

export const metadata: Metadata = { title: "Create workspace" };

const KINDS = [["family_office", "Family office"], ["private_buyer", "Private buyer"], ["seller_entity", "Seller / holding entity"], ["brokerage", "Brokerage"],
  ["law_firm", "Law firm"], ["escrow_partner", "Escrow partner"], ["financial_institution", "Financial institution"], ["corporate", "Corporate"]];

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <div className="w-full max-w-lg">
      <p className="eyebrow">New workspace</p>
      <h1 className="mt-2 text-3xl font-semibold text-navy-900">Create your organization</h1>
      <p className="mt-2 text-sm text-muted-foreground">You become the owner of a new, isolated workspace on a simulated trial. Use fictional details only.</p>
      <ActionForm action={registerAction} className="mt-8 grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="fullName">Full name</Label><Input id="fullName" name="fullName" required minLength={2} maxLength={160} autoComplete="name" /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="email">Work email</Label><Input id="email" name="email" type="email" required autoComplete="email" /></div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" required minLength={12} autoComplete="new-password" />
          <p className="text-xs text-muted-foreground">At least 12 characters, including a letter and a number.</p>
        </div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="organizationName">Organization name</Label><Input id="organizationName" name="organizationName" required minLength={2} /></div>
        <div className="space-y-1.5"><Label htmlFor="organizationKind">Organization type</Label>
          <Select id="organizationKind" name="organizationKind" required defaultValue="family_office">{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
        <div className="space-y-1.5"><Label htmlFor="jurisdiction">Jurisdiction</Label><Input id="jurisdiction" name="jurisdiction" required placeholder="e.g. Singapore" /></div>
        <div className="sm:col-span-2"><SubmitButton size="lg" className="w-full">Create workspace</SubmitButton></div>
      </ActionForm>
      <p className="mt-6 text-sm text-muted-foreground">Already registered? <Link href="/login" className="text-navy-800 underline underline-offset-4">Sign in</Link></p>
    </div>
  );
}
