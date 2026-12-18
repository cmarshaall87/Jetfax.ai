import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/server/auth/tokens";
import { getSessionUser } from "@/server/auth/session";
import { env } from "@/server/env";
import { readDocumentForUser } from "@/server/services/documents";

export const dynamic = "force-dynamic";

/**
 * Local-storage access endpoint. Requires BOTH a valid, unexpired (60s)
 * signed token bound to one object and user, AND the same signed-in user,
 * AND a fresh RLS-checked lookup. (With STORAGE_MODE=supabase, Supabase
 * Storage signed URLs are used instead.)
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const claims = await verifyToken<{ p: string; uid: string; vid: string; fn: string }>(env().SESSION_SECRET, "document-access", token);
  if (!claims) return new NextResponse("Link expired or invalid", { status: 403 });
  const user = await getSessionUser();
  if (!user || user.id !== claims.uid) return new NextResponse("Forbidden", { status: 403 });
  const doc = await readDocumentForUser(user.id, claims.vid, claims.p);
  if (!doc) return new NextResponse("Not found", { status: 404 });
  const safeName = doc.fileName.replace(/[^\w.\- ]+/g, "_");
  return new NextResponse(Buffer.from(doc.bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
}
