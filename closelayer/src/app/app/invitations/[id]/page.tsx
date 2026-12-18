import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { humanize } from "@/lib/utils";
import { getActorContext } from "@/server/services/context";
import { previewInvitation } from "@/server/services/invitations";
import { acceptInvitationAction } from "../../actions";

export const metadata: Metadata = { title: "Closing invitation", referrer: "no-referrer" };

export default async function Invitation({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ id }, { t }] = await Promise.all([params, searchParams]);
  const ctx = await getActorContext();
  const inv = t ? await previewInvitation(ctx.user.id, id, t) : null;
  const actingOrgs = ctx.memberships.filter((m) => m.role !== "viewer");

  if (!inv) {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <PageHeader eyebrow="Invitation" title="This link is not valid" description="It may be incomplete, revoked or replaced. Ask the person who invited you for a new link." />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader eyebrow="You have been invited to a closing" title={inv.title}
        description={<>{inv.reference} · <Money minor={inv.priceMinor} currency={inv.currency} /> · invited by {inv.invitedByName ?? "a participant"}{inv.invitedByOrg ? ` (${inv.invitedByOrg})` : ""}</>} />
      {inv.alreadyParticipant && inv.status !== "pending" ? (
        <Button asChild><Link href={`/app/transactions/${inv.transactionId}`}>Open the closing room</Link></Button>
      ) : inv.status !== "pending" ? (
        <Alert variant="warning" title="Invitation no longer active">This invitation was already used or has been revoked.</Alert>
      ) : inv.expired ? (
        <Alert variant="warning" title="Invitation expired">Ask for a new link.</Alert>
      ) : !inv.emailMatches ? (
        <Alert variant="danger" title="Signed in with a different email">This invitation was issued to another email address. Sign out and sign in (or register) with the invited address.</Alert>
      ) : actingOrgs.length === 0 ? (
        <Alert variant="danger">Your membership is read-only, so you cannot join on behalf of an organization.</Alert>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Join as {humanize(inv.partyRole)}</CardTitle>
            <CardDescription>You will see this transaction&apos;s checklist, documents and status, and only the actions required from you. Funds are held by an independent escrow provider — never by CloseLayer.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={acceptInvitationAction} className="space-y-3">
              <input type="hidden" name="invitationId" value={inv.invitationId} />
              <input type="hidden" name="token" value={t} />
              <div className="space-y-1"><Label htmlFor="inv-org">Joining on behalf of</Label>
                <Select id="inv-org" name="organizationId">{actingOrgs.map((m) => <option key={m.orgId} value={m.orgId}>{m.orgName}</option>)}</Select></div>
              <SubmitButton className="w-full">Accept invitation</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">Simulation only. Fictional data; no real funds or legal effect.</p>
    </div>
  );
}
