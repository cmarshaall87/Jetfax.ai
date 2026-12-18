import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifyPartnerSignature } from "@/integrations/webhook";
import { adminQuery } from "@/server/db/pool";
import { env } from "@/server/env";
import { limiter } from "@/server/security/rate-limit";
import { ingestEscrowEvent } from "@/server/services/partner-ingestion";

export const dynamic = "force-dynamic";

const eventSchema = z.object({
  eventId: z.string().min(6).max(100),
  type: z.enum(["funding.status", "disbursement.status"]),
  transactionReference: z.string().regex(/^CL-\d{4}-[0-9A-Z]{4,8}$/),
  occurredAt: z.string(),
  simulated: z.literal(true),
  data: z.object({
    kind: z.enum(["deposit", "balance", "disbursement"]),
    status: z.enum(["confirmed", "pending"]),
    amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    currency: z.string().length(3),
    providerReference: z.string().min(3).max(100),
    approvalEpoch: z.number().int().positive().optional(),
  }),
});

/**
 * SIMULATED partner webhook (HMAC-SHA256 signed). Demonstrates how a
 * regulated escrow partner would push confirmations: signature + timestamp
 * verification, strict schema validation and idempotent ingestion.
 * Only the mock escrow provider is accepted.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== "paykeeper-mock") return NextResponse.json({ error: "unknown provider" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!limiter("webhook").consume(`wh:${ip}`).allowed) return NextResponse.json({ error: "rate limited" }, { status: 429 });

  const body = await req.text();
  if (body.length > 16_384) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const ts = req.headers.get("x-closelayer-timestamp") ?? "";
  const sig = req.headers.get("x-closelayer-signature") ?? "";
  if (!verifyPartnerSignature(env().PARTNER_WEBHOOK_SECRET, ts, body, sig)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  let parsed: z.infer<typeof eventSchema>;
  try { parsed = eventSchema.parse(JSON.parse(body)); } catch { return NextResponse.json({ error: "invalid payload" }, { status: 400 }); }
  if ((parsed.data.kind === "disbursement") !== (parsed.type === "disbursement.status") || (parsed.data.kind === "disbursement" && !parsed.data.approvalEpoch)) {
    return NextResponse.json({ error: "inconsistent event" }, { status: 400 });
  }
  const tx = await adminQuery((db) => db.query("select id from public.transactions where reference = $1", [parsed.transactionReference]));
  if (!tx.rows[0]) return NextResponse.json({ error: "unknown transaction" }, { status: 404 });
  const d = parsed.data;
  const outcome = await ingestEscrowEvent({
    provider: "paykeeper_mock", eventId: parsed.eventId, type: parsed.type, occurredAt: parsed.occurredAt, simulated: true,
    data: d.kind === "disbursement"
      ? { kind: "disbursement", status: d.status, amountMinor: d.amountMinor, currency: d.currency, providerReference: d.providerReference, approvalEpoch: d.approvalEpoch! }
      : { kind: d.kind, status: d.status, amountMinor: d.amountMinor, currency: d.currency, providerReference: d.providerReference },
  }, tx.rows[0].id);
  return NextResponse.json({ received: true, ...outcome });
}
