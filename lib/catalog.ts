const base = "https://openlibrary.org";
const opts = { signal: AbortSignal.timeout(5500), next: { revalidate: 86400 } };
type OpenBook = { key?:string;title?:string;authors?:{key?:string;name?:string}[];isbn_10?:string[];isbn_13?:string[];languages?:{key?:string}[];publishers?:string[];publish_date?:string;subjects?:string[];covers?:number[];description?:string|{value?:string};works?:{key?:string}[];edition_name?:string };
export type Suggestion = { id?:string;external_id?:string;title:string;authors:string[];cover_url?:string|null;edition?:string };
async function json<T>(path:string):Promise<T|null> {
  try {
    const response=await fetch(base+path,opts);
    return response.ok?await response.json():null;
  } catch { return null; }
}
const cover=(id:number|undefined)=>id&&id>0?`https://covers.openlibrary.org/b/id/${id}-M.jpg`:null;
const clean=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const numeric=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:undefined;
export async function searchOpenLibrary(term:string):Promise<Suggestion[]> {
  type Doc={title?:string;author_name?:string[];cover_i?:number;edition_key?:string[];first_publish_year?:number;editions?:{docs?:{key?:string;title?:string;publish_date?:string[];isbn?:string[]}[]}};
  const params=new URLSearchParams({q:term,limit:"7",fields:"title,author_name,cover_i,edition_key,first_publish_year,editions,editions.key,editions.title,editions.publish_date,editions.isbn"});
  const found=await json<{docs?:Doc[]}>(`/search.json?${params}`);
  const suggestions:Suggestion[]=[];
  for (const work of found?.docs??[]) {
    const editions = work.editions?.docs?.slice(0,3) ?? (work.edition_key??[]).slice(0,1).map(key=>({key,title:work.title,publish_date:undefined,isbn:undefined}));
    for (const edition of editions) {
      const id=edition.key?.split("/").at(-1);
      if (!id||!/^OL\d+M$/.test(id)||suggestions.some(s=>s.external_id===id)) continue;
      suggestions.push({external_id:id,title:clean(edition.title||work.title,250),authors:(work.author_name??[]).slice(0,15).map(a=>clean(a,80)),
        cover_url:cover(work.cover_i),edition:[edition.publish_date?.[0]??work.first_publish_year,edition.isbn?.[0]].filter(Boolean).join(" · ")});
    }
  }
  return suggestions.filter(x=>x.title).slice(0,12);
}
export async function fetchEdition(id:string) {
  if (!/^OL\d{1,15}M$/.test(id)) return null;
  const b=await json<OpenBook>(`/books/${id}.json`);
  if (!b||!clean(b.title,250)) return null;
  const workKey=b.works?.[0]?.key;
  const work=workKey&&/^\/works\/OL\d+W$/.test(workKey)?await json<Omit<OpenBook,"authors"> & {authors?:{author?:{key?:string}}[]}>(workKey+".json"):null;
  const pointers=b.authors?.map(a=>a.key)??work?.authors?.map(a=>a.author?.key)??[];
  const authors=(await Promise.all(pointers.slice(0,10).map(async key=>key&&/^\/authors\/OL\d+A$/.test(key)?clean((await json<{name?:string}>(key+".json"))?.name,80):""))).filter(Boolean);
  const year=clean(b.publish_date,80).match(/\b(1[0-9]{3}|20[0-9]{2}|21[0-9]{2})\b/)?.[0];
  const desc=b.description??work?.description;
  return {
    title:clean(b.title,250),authors:authors.length?authors:["Unknown author"],isbn_10:b.isbn_10?.find(x=>/^[0-9]{9}[0-9X]$/.test(x))??null,
    isbn_13:b.isbn_13?.find(x=>/^[0-9]{13}$/.test(x))??null, language:clean(b.languages?.[0]?.key?.split("/").at(-1),20)||null,
    publisher:clean(b.publishers?.[0],120)||null,edition:clean(b.edition_name,100)||null,publication_year:year?Number(year):null,
    genres:(b.subjects??work?.subjects??[]).slice(0,20).map(x=>clean(x,80)).filter(Boolean),
    description:clean(typeof desc==="object"?desc.value:desc,4000)||null,cover_url:cover(numeric(b.covers?.[0]??work?.covers?.[0])),
    external_source:"open_library",external_id:id,
  };
}
