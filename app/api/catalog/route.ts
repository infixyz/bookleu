import { NextResponse } from "next/server";
import { session } from "@/lib/supabase";
import { isEnglishLanguage, searchIsbnDb, searchOpenLibrary } from "@/lib/catalog";
export async function GET(request:Request) {
  const term=new URL(request.url).searchParams.get("q")?.trim()??"";
  if (term.length<2||term.length>120) return NextResponse.json({suggestions:[]});
  const {db,user}=await session();
  if(!db||!user) return NextResponse.json({error:"Sign in to search the catalog."},{status:401});
  const allowance=await db.rpc("allow_catalog_search");
  if(allowance.error) return NextResponse.json({error:"The catalog could not be reached."},{status:503});
  if(!allowance.data) return NextResponse.json({error:"Too many searches. Try again in a minute."},{status:429});
  const localSearch = async () => {
    const {data} = await db.rpc("local_book_search",{term});
    const rows = (data ?? []) as {id:string;external_id:string|null;title:string;authors:string[];cover_url:string|null;edition:string|null;publication_year:number|null;isbn_13:string|null}[];
    if (!rows.length) return rows;
    const languages = await db.from("books").select("id,language").in("id",rows.map(row => row.id));
    const english = new Set(languages.data?.filter(row => isEnglishLanguage(row.language)).map(row => row.id));
    return rows.filter(row => english.has(row.id));
  };
  const [rows,external] = await Promise.all([localSearch(), searchOpenLibrary(term)]);
  const known=new Set(rows.map(b=>b.external_id));
  const knownIsbns=new Set(rows.map(b=>b.isbn_13));
  const fallback=external.length ? [] : await searchIsbnDb(term);
  return NextResponse.json({suggestions:[
    ...rows.map(b=>({id:b.id,title:b.title,authors:b.authors,cover_url:b.cover_url,edition:[b.edition,b.publication_year,b.isbn_13].filter(Boolean).join(" · ")})),
    ...external.filter(x=>!known.has(x.external_id??null)),
    ...fallback.filter(x=>!knownIsbns.has(x.isbnDb?.isbn??null)),
  ].slice(0,16)});
}
