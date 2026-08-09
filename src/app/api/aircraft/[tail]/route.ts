import { NextResponse } from "next/server";
import { getReport, normalizeTail } from "@/lib/data";

// GET /api/aircraft/:tail — returns the full JetFax report as JSON.
export async function GET(_req: Request, { params }: { params: Promise<{ tail: string }> }) {
  const { tail } = await params;
  const report = getReport(tail);
  if (!report) {
    return NextResponse.json(
      { error: "not_found", tail: normalizeTail(tail), message: "No JetFax report available for this tail number." },
      { status: 404 },
    );
  }
  return NextResponse.json(report);
}
