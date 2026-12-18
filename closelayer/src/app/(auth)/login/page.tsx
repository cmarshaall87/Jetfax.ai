import type { Metadata } from "next";
import Link from "next/link";
import { safeNext } from "@/lib/safe-next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const PERSONAS = [
  { email: "amelia.tan@meridian-straits.example", name: "Amelia Tan", role: "Buyer · Meridian Straits Family Office (SG)" },
  { email: "henrik.valdane@valdane-marine.example", name: "Henrik Valdane", role: "Seller · Valdane Marine Holdings (LU)" },
  { email: "sofia.marchetti@aster-keel.example", name: "Sofia Marchetti", role: "Buyer's broker · Aster & Keel (MC)" },
  { email: "julien.arnaud@northmoor.example", name: "Julien Arnaud", role: "Central agent · Northmoor Yachting (FR)" },
  { email: "rachel.whitfield@tan-whitfield.example", name: "Rachel Whitfield", role: "Buyer counsel · Tan Whitfield LLP (SG)" },
  { email: "claire.moreau@moreau-albrecht.example", name: "Claire Moreau", role: "Seller counsel · Moreau Albrecht (FR)" },
  { email: "tomas.grech@harbourline.example", name: "Tomas Grech", role: "Escrow agent · Harbourline Escrow Trust (MT)" },
  { email: "daniel.koh@meridian-straits.example", name: "Daniel Koh", role: "Read-only analyst · Meridian Straits" },
  { email: "oscar.lindgren@corvid-ridge.example", name: "Oscar Lindgren", role: "Unrelated tenant · Corvid Ridge Capital (CH)" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getSessionUser()) redirect(next);
  const demo = process.env.DEMO_MODE === "true";
  return (
    <div className="w-full max-w-md">
      <p className="eyebrow">Secure sign-in</p>
      <h1 className="mt-2 text-3xl font-semibold text-navy-900">Welcome to CloseLayer</h1>
      <p className="mt-2 text-sm text-muted-foreground">Sign in to your organization&apos;s workspace.</p>
      <LoginForm next={next} personas={demo ? PERSONAS : []} demoPassword={demo ? (process.env.DEMO_PASSWORD || "CloseLayer-Demo-2026") : undefined} />
      <p className="mt-6 text-sm text-muted-foreground">New organization? <Link href={next === "/app" ? "/register" : `/register?next=${encodeURIComponent(next)}`} className="text-navy-800 underline underline-offset-4">Create a workspace</Link></p>
    </div>
  );
}
