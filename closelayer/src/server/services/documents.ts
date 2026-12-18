import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { canReviewDocument, canUploadDocument } from "@/core/authz/policy";
import type { PartyRole } from "@/core/types";
import { withUser } from "../db/pool";
import { ACCESS_URL_TTL_SECONDS, MAX_UPLOAD_BYTES, sniffFile, storage } from "../storage";
import { loadTxActor, orgForPartyRole } from "./context";
import { fail } from "./result";
import { loadTransaction } from "./transactions";

export const DOCUMENT_CATEGORIES = ["title", "bill_of_sale", "purchase_agreement", "inspection_report", "survey", "classification",
  "registry", "kyc", "proof_of_funds", "protocol_of_delivery", "closing_statement", "other"] as const;

export const uploadSchema = z.object({
  transactionId: z.string().uuid(),
  documentId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || undefined),
  category: z.enum(DOCUMENT_CATEGORIES).optional(),
  title: z.string().trim().min(2).max(200).optional(),
  visibility: z.enum(["all_parties", "owner_only"]).default("all_parties"),
  idempotencyKey: z.string().uuid(),
});

export async function uploadDocument(userId: string, input: z.input<typeof uploadSchema>, file: { name: string; type: string; bytes: Uint8Array }) {
  const p = uploadSchema.parse(input);
  if (file.bytes.byteLength === 0) fail("VALIDATION", "The file is empty.");
  if (file.bytes.byteLength > MAX_UPLOAD_BYTES) fail("VALIDATION", "Files are limited to 10 MB.");
  const sniffed = sniffFile(file.bytes, file.type);
  if (!sniffed) fail("VALIDATION", "Only PDF, PNG and JPEG files are accepted, and the content must match the file type.");
  const fileName = file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || `document.${sniffed.ext}`;
  const sha256 = createHash("sha256").update(file.bytes).digest("hex");

  return withUser(userId, async (db) => {
    await loadTransaction(db, p.transactionId);
    const dup = await db.query("select document_id from public.document_versions where idempotency_key = $1", [p.idempotencyKey]);
    if (dup.rows[0]) return { documentId: dup.rows[0].document_id as string, duplicate: true };
    const actor = await loadTxActor(db, p.transactionId, userId);
    const d = canUploadDocument(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);

    let documentId = p.documentId;
    if (documentId) {
      const doc = await db.query("select id, owner_org_id from public.documents where id = $1 and transaction_id = $2", [documentId, p.transactionId]);
      if (!doc.rows[0]) fail("NOT_FOUND", "Document not found.");
      const own = await db.query("select public.is_org_actor($1) as ok", [doc.rows[0].owner_org_id]);
      if (!own.rows[0].ok) fail("FORBIDDEN", "Only the owning organization can add a new version of this document.");
    } else {
      if (!p.category || !p.title) fail("VALIDATION", "Choose a category and title for the new document.");
      const ownerOrg = await (async () => {
        for (const role of actor.actingRoles as PartyRole[]) {
          const org = await orgForPartyRole(db, p.transactionId, role);
          if (org) return org;
        }
        const creator = await db.query("select created_by_org_id from public.transactions where id = $1", [p.transactionId]);
        return creator.rows[0]?.created_by_org_id as string | undefined;
      })();
      if (!ownerOrg) fail("FORBIDDEN", "You are not an acting participant.");
      const r = await db.query(
        `insert into public.documents (transaction_id, owner_org_id, category, title, visibility, created_by)
         values ($1,$2,$3,$4,$5,auth.uid()) returning id`, [p.transactionId, ownerOrg, p.category, p.title, p.visibility]);
      documentId = r.rows[0].id as string;
    }
    const objectPath = `tx/${p.transactionId}/${documentId}/${randomUUID()}.${sniffed.ext}`;
    await db.query(
      `insert into public.document_versions (document_id, transaction_id, version, storage_path, file_name, mime_type, size_bytes, sha256, uploaded_by, idempotency_key)
       values ($1,$2,0,$3,$4,$5,$6,$7,auth.uid(),$8)`,
      [documentId, p.transactionId, objectPath, fileName, sniffed.mime, file.bytes.byteLength, sha256, p.idempotencyKey]);
    // Write the object last: if storage fails the DB transaction rolls back.
    await storage().put(objectPath, file.bytes, sniffed.mime);
    return { documentId: documentId!, duplicate: false };
  });
}

/** Issue a 60-second access URL for one document version, after an RLS-checked lookup. */
export async function issueDocumentAccess(userId: string, versionId: string): Promise<string> {
  if (!z.string().uuid().safeParse(versionId).success) fail("NOT_FOUND", "Document not found.");
  return withUser(userId, async (db) => {
    const r = await db.query(
      `select v.id, v.storage_path, v.file_name, v.transaction_id, v.document_id, v.version
         from public.document_versions v where v.id = $1`, [versionId]);
    const row = r.rows[0];
    if (!row) fail("NOT_FOUND", "Document not found.");
    await db.query("select public.append_audit_event($1, null, 'document.access_granted', 'document', $2, $3, null)",
      [row.transaction_id, row.document_id, JSON.stringify({ version: row.version, ttl_seconds: ACCESS_URL_TTL_SECONDS })]);
    return storage().createAccessUrl(row.storage_path, { ttlSeconds: ACCESS_URL_TTL_SECONDS, fileName: row.file_name, userId, versionId: row.id });
  });
}

/** Re-validate a local access token's target against RLS before streaming bytes. */
export async function readDocumentForUser(userId: string, versionId: string, objectPath: string) {
  return withUser(userId, async (db) => {
    const r = await db.query("select storage_path, file_name, mime_type from public.document_versions where id = $1 and storage_path = $2", [versionId, objectPath]);
    if (!r.rows[0]) return null;
    const bytes = await storage().get(objectPath);
    return { bytes, fileName: r.rows[0].file_name as string, mimeType: r.rows[0].mime_type as string };
  });
}

export async function setDocumentReview(userId: string, transactionId: string, documentId: string, status: string) {
  const s = z.enum(["under_review", "accepted", "rejected"]).parse(status);
  return withUser(userId, async (db) => {
    await loadTransaction(db, transactionId);
    const actor = await loadTxActor(db, transactionId, userId);
    const d = canReviewDocument(actor);
    if (!d.allowed) fail("FORBIDDEN", d.reason);
    const r = await db.query("update public.documents set review_status = $1 where id = $2 and transaction_id = $3 returning id", [s, documentId, transactionId]);
    if (!r.rows[0]) fail("NOT_FOUND", "Document not found.");
  });
}

export async function listAllDocuments(userId: string) {
  return withUser(userId, async (db) => {
    const r = await db.query(
      `select d.id, d.title, d.category, d.visibility, d.review_status, d.current_version, d.updated_at, d.transaction_id,
              t.reference, o.name as owner_org_name,
              (select v.id from public.document_versions v where v.document_id = d.id order by v.version desc limit 1) as latest_version_id
         from public.documents d join public.transactions t on t.id = d.transaction_id
         join public.organizations o on o.id = d.owner_org_id
        order by d.updated_at desc limit 200`);
    return r.rows.map((x) => ({ id: x.id as string, title: x.title as string, category: x.category as string, visibility: x.visibility as string,
      reviewStatus: x.review_status as string, currentVersion: x.current_version as number, updatedAt: x.updated_at as string,
      transactionId: x.transaction_id as string, reference: x.reference as string, ownerOrgName: x.owner_org_name as string,
      latestVersionId: x.latest_version_id as string | null }));
  });
}
