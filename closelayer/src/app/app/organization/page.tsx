import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDate, humanize } from "@/lib/utils";
import { getActorContext } from "@/server/services/context";
import { listMembers } from "@/server/services/organizations";
import { addMemberAction, changeRoleAction, removeMemberAction } from "../actions";

export const metadata: Metadata = { title: "Organization" };

export default async function Organization() {
  const ctx = await getActorContext();
  const orgs = await Promise.all(ctx.memberships.map(async (m) => ({ m, members: await listMembers(ctx.user.id, m.orgId) })));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administrator portal" title="Organization" description="Multi-tenant workspace management. Members see only their organization's data and the transactions it is invited to." />
      {orgs.map(({ m, members }) => {
        const admin = m.role === "owner" || m.role === "admin";
        return (
          <Card key={m.orgId}>
            <CardHeader>
              <CardTitle>{m.orgName}</CardTitle>
              <CardDescription>{humanize(m.orgKind)} · {m.jurisdiction} · Workspace ID <code className="rounded bg-muted px-1">{m.orgSlug}</code> · Your role <Badge variant="outline">{m.role}</Badge></CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 px-0">
              <Table>
                <THead><TR><TH>Member</TH><TH>Title</TH><TH>Role</TH><TH>Since</TH>{admin && <TH>Manage</TH>}</TR></THead>
                <TBody>
                  {members.map((u) => (
                    <TR key={u.id}>
                      <TD><p className="font-medium text-navy-900">{u.fullName || u.email}</p><p className="text-xs text-muted-foreground">{u.email}</p></TD>
                      <TD className="text-sm">{u.title || "—"}</TD>
                      <TD><StatusPill status="info" label={u.role} /></TD>
                      <TD className="text-xs">{formatDate(u.since)}</TD>
                      {admin && <TD>
                        {u.userId !== ctx.user.id && (
                          <div className="flex flex-wrap items-center gap-2">
                            <ActionForm action={changeRoleAction} compact className="flex items-center gap-1">
                              <input type="hidden" name="organizationId" value={m.orgId} /><input type="hidden" name="membershipId" value={u.id} />
                              <Select name="role" defaultValue={u.role} className="h-8 w-28 text-xs" aria-label={`Role for ${u.fullName}`}>
                                {["owner", "admin", "member", "viewer"].map((r) => <option key={r} value={r}>{r}</option>)}
                              </Select>
                              <SubmitButton size="sm" variant="outline">Save</SubmitButton>
                            </ActionForm>
                            <ActionForm action={removeMemberAction} compact>
                              <input type="hidden" name="organizationId" value={m.orgId} /><input type="hidden" name="membershipId" value={u.id} />
                              <SubmitButton size="sm" variant="ghost">Remove</SubmitButton>
                            </ActionForm>
                          </div>
                        )}
                      </TD>}
                    </TR>
                  ))}
                </TBody>
              </Table>
              {admin && (
                <div className="px-6">
                  <p className="eyebrow">Add a member</p>
                  <ActionForm action={addMemberAction} className="mt-2 grid gap-3 md:grid-cols-[1.4fr_1fr_140px_auto] md:items-end" resetOnSuccess>
                    <input type="hidden" name="organizationId" value={m.orgId} />
                    <div className="space-y-1"><Label htmlFor={`em-${m.orgId}`}>Email of a registered user</Label><Input id={`em-${m.orgId}`} name="email" type="email" required /></div>
                    <div className="space-y-1"><Label htmlFor={`ti-${m.orgId}`}>Title</Label><Input id={`ti-${m.orgId}`} name="title" maxLength={120} /></div>
                    <div className="space-y-1"><Label htmlFor={`ro-${m.orgId}`}>Role</Label><Select id={`ro-${m.orgId}`} name="role" defaultValue="member"><option value="admin">admin</option><option value="member">member</option><option value="viewer">viewer</option></Select></div>
                    <SubmitButton>Add</SubmitButton>
                  </ActionForm>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
