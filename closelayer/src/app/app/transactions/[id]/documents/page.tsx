import { randomUUID } from "node:crypto";
import { Download, EyeOff, FileText, Lock } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { StatusPill } from "@/components/app/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/misc";
import { canUploadDocument } from "@/core/authz/policy";
import { isLocked } from "@/core/engine/states";
import { formatBytes, formatDateTime, humanize } from "@/lib/utils";
import { getTemplate } from "@/modules/assets/registry";
import { DOCUMENT_CATEGORIES } from "@/server/services/documents";
import { reviewDocumentAction, uploadDocumentAction } from "../../../actions";
import { loadRoom } from "../room";

export default async function DocumentVault({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  const { transaction: tx, actor } = room;
  const canUpload = canUploadDocument(actor).allowed && !isLocked(tx.status);
  const checklist = (() => { try { return getTemplate(tx.templateKey).template.documentChecklist; } catch { return []; } })();

  return (
    <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Lock className="size-4 text-gold-500" /> Document vault</CardTitle>
          <CardDescription>Private storage. Each download is authorized, logged in the audit trail and served through a link that expires after 60 seconds. Versions are immutable and SHA-256 fingerprinted.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {room.documents.length === 0 && <EmptyState title="No documents yet">Upload title, inspection and agreement documents to the vault.</EmptyState>}
          {room.documents.map((d) => (
            <div key={d.id} className="rounded-lg border bg-ivory-50 p-4" data-document={d.title}>
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div className="flex min-w-0 gap-3">
                  <FileText className="mt-0.5 size-5 shrink-0 text-navy-700" aria-hidden />
                  <div className="min-w-0">
                    <p className="font-medium text-navy-900">{d.title}</p>
                    <p className="text-xs text-muted-foreground">{humanize(d.category)} · owned by {d.ownerOrgName} · v{d.currentVersion}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusPill status={d.reviewStatus} />
                      {d.visibility === "owner_only" && <Badge variant="outline"><EyeOff className="size-3" /> Owner organization only</Badge>}
                    </div>
                  </div>
                </div>
                {canUpload && (
                  <ActionForm action={reviewDocumentAction} compact className="flex items-center gap-2">
                    <input type="hidden" name="transactionId" value={tx.id} />
                    <input type="hidden" name="documentId" value={d.id} />
                    <Select name="status" defaultValue={d.reviewStatus === "submitted" ? "under_review" : d.reviewStatus} className="h-8 w-36 text-xs" aria-label={`Review status for ${d.title}`}>
                      <option value="under_review">Under review</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option>
                    </Select>
                    <SubmitButton size="sm" variant="outline">Set</SubmitButton>
                  </ActionForm>
                )}
              </div>
              <ul className="mt-3 divide-y rounded-md border bg-card">
                {d.versions.map((v) => (
                  <li key={v.id} className="flex flex-col gap-1 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0">
                      <strong className="text-navy-900">v{v.version}</strong> · {v.fileName} · {formatBytes(v.sizeBytes)} · {v.uploadedByName ?? "—"} · {formatDateTime(v.createdAt)}
                      <span className="block truncate font-mono text-[10px] text-muted-foreground" title={v.sha256}>sha256 {v.sha256}</span>
                    </span>
                    <Button asChild size="sm" variant="ghost"><a href={`/api/documents/version/${v.id}`} rel="noopener"><Download /> Open</a></Button>
                  </li>
                ))}
              </ul>
              {canUpload && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-muted-foreground">Upload a new version</summary>
                  <ActionForm action={uploadDocumentAction} className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center" resetOnSuccess compact>
                    <input type="hidden" name="transactionId" value={tx.id} />
                    <input type="hidden" name="documentId" value={d.id} />
                    <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                    <Input type="file" name="file" accept="application/pdf,image/png,image/jpeg" required className="h-9 text-xs" aria-label={`New version of ${d.title}`} />
                    <SubmitButton size="sm">Upload</SubmitButton>
                  </ActionForm>
                </details>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="space-y-6">
        {canUpload && (
          <Card>
            <CardHeader><CardTitle>Add a document</CardTitle><CardDescription>PDF, PNG or JPEG up to 10 MB. Content is verified against the file type. Use fictional documents only.</CardDescription></CardHeader>
            <CardContent>
              <ActionForm action={uploadDocumentAction} className="space-y-3" resetOnSuccess>
                <input type="hidden" name="transactionId" value={tx.id} />
                <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                <div className="space-y-1"><Label htmlFor="d-title">Title</Label><Input id="d-title" name="title" required minLength={2} maxLength={200} /></div>
                <div className="space-y-1"><Label htmlFor="d-cat">Category</Label><Select id="d-cat" name="category" defaultValue="other">{DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></div>
                <div className="space-y-1"><Label htmlFor="d-vis">Visibility</Label>
                  <Select id="d-vis" name="visibility"><option value="all_parties">All transaction parties</option><option value="owner_only">My organization only</option></Select></div>
                <div className="space-y-1"><Label htmlFor="d-file">File</Label><Input id="d-file" type="file" name="file" accept="application/pdf,image/png,image/jpeg" required /></div>
                <SubmitButton className="w-full">Upload to vault</SubmitButton>
              </ActionForm>
            </CardContent>
          </Card>
        )}
        {checklist.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Template checklist</CardTitle><CardDescription>Typical documents for this asset template.</CardDescription></CardHeader>
            <CardContent><ul className="space-y-1.5 text-sm">{checklist.map((c) => <li key={c} className="flex gap-2"><span className="mt-2 size-1 rounded-full bg-gold-500" aria-hidden />{c}</li>)}</ul></CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
