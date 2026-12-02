import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export const oauthNextCookie = "bookden-oauth-next";
export const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export async function database() {
  if (!configured) return null;
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try { values.forEach(({ name, value, options }) => jar.set(name, value, options)); }
        catch { /* Session refresh is handled by the proxy in Server Components. */ }
      },
    },
  });
}

export function adminDatabase() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!configured || !key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}

export const session = cache(async () => {
  const db = await database();
  const { data } = db ? await db.auth.getUser() : { data: null };
  return { db, user: data?.user ?? null };
});
