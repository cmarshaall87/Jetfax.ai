"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/app/action-form";
import { DomainError } from "@/core/engine/errors";
import { safeNext } from "@/lib/safe-next";
import { signIn, signUp } from "@/server/auth/session";
import { clientIp, enforceRateLimit } from "@/server/security/request";
import { bootstrapOrganization, registerSchema } from "@/server/services/organizations";

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(fd.get("password") ?? "").slice(0, 128);
  try {
    const ip = await clientIp();
    enforceRateLimit("login", `${ip}`);
    enforceRateLimit("login", `${ip}:${email}`);
  } catch (e) {
    return { ok: false, error: e instanceof DomainError ? e.message : "Too many attempts." };
  }
  if (!email || !password) return { ok: false, error: "Enter your email and password." };
  const ok = await signIn(email, password);
  // Generic message: do not reveal whether the account exists.
  if (!ok) return { ok: false, error: "Those credentials were not recognised." };
  redirect(safeNext(fd.get("next")));
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    enforceRateLimit("register", await clientIp());
  } catch (e) {
    return { ok: false, error: e instanceof DomainError ? e.message : "Too many attempts." };
  }
  const parsed = registerSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" · ") };
  const p = parsed.data;
  const created = await signUp(p.email, p.password, p.fullName);
  if (!created.ok) return { ok: false, error: "Registration could not be completed with these details." };
  try {
    await bootstrapOrganization(created.userId, { name: p.organizationName, kind: p.organizationKind, jurisdiction: p.jurisdiction });
  } catch {
    return { ok: false, error: "Your account was created but the workspace could not be set up. Contact support." };
  }
  const ok = await signIn(p.email, p.password);
  if (!ok) return { ok: true, message: "Account created. Check your email to confirm, then sign in." };
  redirect(safeNext(fd.get("next")));
}
