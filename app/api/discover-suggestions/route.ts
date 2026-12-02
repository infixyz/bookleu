import { NextResponse } from "next/server";
import { discoveryQuery } from "@/lib/discovery-search";
import { rankBookSuggestions } from "@/lib/search-suggestions";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 120 || !/[\p{L}\p{N}]/u.test(query)) return NextResponse.json({suggestions: []});
  const {db,args} = await discoveryQuery(Object.fromEntries(params));
  if (!db) return NextResponse.json({suggestions: []});
  const {data,error} = await db.rpc("discover_books", {...args, page_offset: 0});
  if (error) return NextResponse.json({suggestions: []}, {status: 503});
  return NextResponse.json({suggestions: rankBookSuggestions(data ?? [],query)}, {headers: {"Cache-Control": "private, no-store"}});
}
