import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/supabase";
import { safePath } from "@/lib/domain";
export async function GET(request: NextRequest) {
  const origin = process.env.APP_URL || request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");
  const db = await database();
  if (db && code) {
    const auth=await db.auth.exchangeCodeForSession(code);
    if (!auth.error && auth.data.user?.email_confirmed_at) {
      const {data}=await db.from("profiles").select("username").eq("id",auth.data.user.id).single();
      return NextResponse.redirect(new URL(data?.username?safePath(request.nextUrl.searchParams.get("next")):"/onboarding",origin));
    }
    await db.auth.signOut();
  }
  return NextResponse.redirect(new URL("/login?error=oauth",origin));
}
