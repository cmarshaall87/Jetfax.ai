import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "@/core/engine/errors";
import { getSessionUser } from "@/server/auth/session";
import { limiter } from "@/server/security/rate-limit";
import { issueDocumentAccess } from "@/server/services/documents";

export const dynamic = "force-dynamic";

/** Authorize, audit-log and redirect to a 60-second access URL for one document version. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ versionId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  if (!limiter("documentAccess").consume(`doc:${user.id}`).allowed) return new NextResponse("Too many requests", { status: 429 });
  const { versionId } = await params;
  try {
    const url = await issueDocumentAccess(user.id, versionId);
    return NextResponse.redirect(new URL(url, req.url), { status: 303, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof DomainError && e.code === "NOT_FOUND") return new NextResponse("Not found", { status: 404 });
    console.error("[closelayer] document access failed", e);
    return new NextResponse("Unable to open document", { status: 500 });
  }
}
