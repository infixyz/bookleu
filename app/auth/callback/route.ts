import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { oauthNextCookie } from "@/lib/supabase";
import { safePath } from "@/lib/domain";

export async function GET(request: NextRequest) {
  const origin = process.env.APP_URL || request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const response = NextResponse.redirect(new URL("/login?error=oauth", origin));
  response.headers.set("Cache-Control", "private, no-store");
  response.cookies.delete(oauthNextCookie);
  if (!url || !key || !code) return response;

  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: updates => {
        for (const {name, value, options} of updates) response.cookies.set(name, value, options);
      },
    },
  });
  const auth = await db.auth.exchangeCodeForSession(code);
  if (auth.error) {
    console.warn("Google sign-in session exchange failed", auth.error.code ?? "unknown");
    return response;
  }
  if (!auth.data.user?.email_confirmed_at) {
    await db.auth.signOut();
    return response;
  }
  const {data} = await db.from("profiles").select("username").eq("id", auth.data.user.id).maybeSingle();
  const next = request.cookies.get(oauthNextCookie)?.value ?? request.nextUrl.searchParams.get("next");
  response.headers.set("Location", new URL(data?.username ? safePath(next) : "/onboarding", origin).href);
  return response;
}
