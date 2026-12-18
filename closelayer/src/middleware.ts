import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge gate for /app: redirects visitors without a session cookie.
 * This is a convenience only — every page, action and route handler
 * verifies the session server-side, and the database enforces RLS.
 */
function toLogin(req: NextRequest) {
  const url = new URL("/login", req.url);
  const back = req.nextUrl.pathname + req.nextUrl.search;
  if (back !== "/app") url.searchParams.set("next", back); // validated again by the login action
  return NextResponse.redirect(url);
}

export async function middleware(req: NextRequest) {
  if (process.env.AUTH_MODE === "supabase") {
    let res = NextResponse.next({ request: req });
    const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          for (const c of list) req.cookies.set(c.name, c.value);
          res = NextResponse.next({ request: req });
          for (const c of list) res.cookies.set(c.name, c.value, c.options);
        },
      },
    });
    const { data } = await sb.auth.getUser();
    if (!data.user) return toLogin(req);
    return res;
  }
  if (!req.cookies.get("cl_session")) return toLogin(req);
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*"] };
