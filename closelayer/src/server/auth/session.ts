import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env, isProduction } from "../env";
import { adminQuery } from "../db/pool";
import { signToken, verifyToken } from "./tokens";

export const SESSION_COOKIE = "cl_session";
const SESSION_TTL = 8 * 60 * 60;

export interface SessionUser { id: string; email: string; fullName: string }

async function supabase() {
  const e = env();
  const store = await cookies();
  return createServerClient(e.NEXT_PUBLIC_SUPABASE_URL!, e.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { for (const c of list) store.set(c.name, c.value, c.options); } catch { /* called from a Server Component */ }
      },
    },
  });
}

async function profile(userId: string): Promise<SessionUser | null> {
  const r = await adminQuery((db) => db.query("select id, email, full_name from public.users where id = $1", [userId]));
  const row = r.rows[0];
  return row ? { id: row.id, email: row.email, fullName: row.full_name } : null;
}

/** Resolve the signed-in user (verified server-side on every request). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const e = env();
  if (e.AUTH_MODE === "supabase") {
    const sb = await supabase();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    return profile(data.user.id);
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const claims = await verifyToken<{ sub?: string }>(e.SESSION_SECRET, "session", token);
  if (!claims?.sub) return null;
  return profile(claims.sub);
});

export async function requireUser(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect("/login");
  return u;
}

export async function signIn(email: string, password: string): Promise<boolean> {
  const e = env();
  const normalized = email.trim().toLowerCase();
  if (e.AUTH_MODE === "supabase") {
    const { error } = await (await supabase()).auth.signInWithPassword({ email: normalized, password });
    return !error;
  }
  // bcrypt comparison inside Postgres (pgcrypto), same hash format as Supabase Auth
  const r = await adminQuery((db) => db.query(
    `select id from auth.users
      where email = $1 and encrypted_password is not null
        and encrypted_password = extensions.crypt($2, encrypted_password)`, [normalized, password]));
  const id: string | undefined = r.rows[0]?.id;
  if (!id) return false;
  const token = await signToken(e.SESSION_SECRET, "session", { sub: id }, SESSION_TTL);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: isProduction(), sameSite: "lax", path: "/", maxAge: SESSION_TTL,
  });
  return true;
}

export async function signUp(email: string, password: string, fullName: string): Promise<{ ok: true; userId: string } | { ok: false }> {
  const e = env();
  const normalized = email.trim().toLowerCase();
  if (e.AUTH_MODE === "supabase") {
    const { data, error } = await (await supabase()).auth.signUp({ email: normalized, password, options: { data: { full_name: fullName } } });
    if (error || !data.user) return { ok: false };
    return { ok: true, userId: data.user.id };
  }
  try {
    const r = await adminQuery((db) => db.query(
      `insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at)
       values ($1, extensions.crypt($2, extensions.gen_salt('bf', 10)), $3, now()) returning id`,
      [normalized, password, JSON.stringify({ full_name: fullName })]));
    return { ok: true, userId: r.rows[0].id };
  } catch {
    return { ok: false };
  }
}

export async function signOut() {
  if (env().AUTH_MODE === "supabase") await (await supabase()).auth.signOut();
  (await cookies()).delete(SESSION_COOKIE);
}
