import { NextResponse } from "next/server";
import { getAircraft, normalizeTail } from "@/lib/data";

// POST /api/booking — submit a direct charter request (no broker in the middle).
//
// In production this would persist the lead and notify the operator. Here we
// validate the payload and return a confirmation so the flow is fully wired.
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

  if (!tail || !name || !email) {
    return NextResponse.json({ error: "missing_fields", required: ["tail", "name", "email"] }, { status: 400 });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const aircraft = getAircraft(tail);
  if (!aircraft) {
    return NextResponse.json({ error: "aircraft_not_found", tail }, { status: 404 });
  }

  const reference = `JFB-${tail.replace(/[^A-Z0-9]/g, "")}-${name.length}${email.length}`;

  return NextResponse.json({
    ok: true,
    reference,
    tail,
    operator: aircraft.availability.operator,
    message: `Charter request received for ${tail}. ${aircraft.availability.operator} will be in touch directly — no broker, no markup.`,
  });
}
