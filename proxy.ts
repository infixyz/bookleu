import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
    const code = request.nextUrl.searchParams.get("code");
    if (code) {
      // Supabase can return the browser to the project Site URL after authentication.
      const callback = request.nextUrl.clone();
      callback.pathname = "/auth/callback";
      callback.search = new URLSearchParams({ code }).toString();
      const response = NextResponse.redirect(callback);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || request.nextUrl.pathname === "/auth/callback") return response;
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Refresh expired sessions here. Server-side authorization still uses getUser().
  await db.auth.getClaims();
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"] };
