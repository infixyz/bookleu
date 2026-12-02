import { cookies } from "next/headers";
import { conditions, offers, sorts } from "./domain";
import { session } from "./supabase";

export type Params = Record<string, string | string[] | undefined>;

export async function discoveryQuery(params: Params) {
  const [{ db, user }, jar] = await Promise.all([session(), cookies()]);
  const settings = user && db ? (await db.from("user_settings")
    .select("location_id,discovery_sort,radius_km").eq("user_id",user.id).maybeSingle()).data : null;
  const str = (key: string) => typeof params[key] === "string" ? params[key].slice(0,120) : "";
  const valid = <T extends string>(value: string, choices: readonly T[]) => choices.find(item => item === value);
  const price = (key: string) => {
    const number = Number(str(key));
    return Number.isSafeInteger(number) && number >= 1 && number <= 1000000 ? number : null;
  };
  return { db, user, str, args: {
    area: settings?.location_id || jar.get("bookden-area")?.value || null,
    radius: Math.round(Math.min(250, Math.max(1, Number(str("radius") || settings?.radius_km || jar.get("bookden-radius")?.value || 15) || 15))),
    ordering: valid(str("sort") || settings?.discovery_sort || jar.get("bookden-sort")?.value || "", sorts) ?? "nearest",
    term: str("q").trim(),
    mode: valid(str("mode"), offers) ?? null,
    category: str("genre"),
    book_language: str("language"),
    quality: valid(str("quality"), conditions) ?? null,
    minimum: price("min"),
    maximum: price("max"),
    author: str("author"),
    page_offset: Math.min(2400, Math.max(0, Math.floor(Number(str("offset")) || 0))),
    availability: valid(str("availability"), ["active","sold","swapped","given_away"] as const) ?? "active",
    saved_only: str("saved") === "yes",
  } };
}
