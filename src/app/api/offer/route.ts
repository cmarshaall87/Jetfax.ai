import { NextResponse } from "next/server";
import { getAircraft, normalizeTail } from "@/lib/data";

// POST /api/offer — submit a direct purchase offer on any aircraft, even one
// that is not officially listed for sale. A core JetFax idea: cut out brokers
// and let a buyer reach the owner directly.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const tail = normalizeTail(String(body.tail ?? ""));
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim();
  const amount = Number(body.amount);

  if (!tail || !name || !email || !Number.isFinite(amount)) {
    return NextResponse.json(
      { error: "missing_fields", required: ["tail", "name", "email", "amount"] },
      { status: 400 },
    );
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }
  if (amount <= 0) {
    return NextResponse.json({ error: "invalid_amount" }, { status: 400 });
  }

  const aircraft = getAircraft(tail);
  if (!aircraft) {
    return NextResponse.json({ error: "aircraft_not_found", tail }, { status: 404 });
  }

  const reference = `JFO-${tail.replace(/[^A-Z0-9]/g, "")}-${Math.round(amount / 1000)}`;
  const listed = aircraft.availability.forSale;

  return NextResponse.json({
    ok: true,
    reference,
    tail,
    listed,
    message: listed
      ? `Offer of $${amount.toLocaleString()} submitted for ${tail}. We'll relay it to the seller directly.`
      : `${tail} isn't officially for sale — but your offer of $${amount.toLocaleString()} is on its way to the owner. Every plane has a price.`,
  });
}
