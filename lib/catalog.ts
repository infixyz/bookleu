import { safeCover } from "./domain.ts";

const base = "https://openlibrary.org";
type OpenBook = { key?:string;title?:string;authors?:{key?:string;name?:string}[];isbn_10?:string[];isbn_13?:string[];languages?:{key?:string}[];publishers?:string[];publish_date?:string;subjects?:string[];covers?:number[];description?:string|{value?:string};works?:{key?:string}[];edition_name?:string };
export type Suggestion = {
  id?: string; external_id?: string; title: string; authors: string[]; cover_url?: string | null; edition?: string;
  isbnDb?: { isbn: string; language: string; year: string; edition: string; publisher: string };
};
async function json<T>(path:string):Promise<T|null> {
  try {
    const response=await fetch(base+path,{ signal: AbortSignal.timeout(3500), next: { revalidate: 86400 } });
    return response.ok?await response.json():null;
  } catch { return null; }
}
const cover=(id:number|undefined)=>id&&id>0?`https://covers.openlibrary.org/b/id/${id}-M.jpg`:null;
const clean=(value:unknown,max:number)=>typeof value==="string"?value.replaceAll(String.fromCharCode(0),"").trim().slice(0,max):"";
const numeric=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:undefined;
export function isEnglishLanguage(value: unknown) {
  const code = clean(value,40).toLowerCase().split("/").at(-1) ?? "";
  return code === "eng" || code === "english" || /^en(?:[-_][a-z]{2,8})?$/.test(code);
}

type SearchEdition = {key?: string; title?: string; language?: string[]; publish_date?: string[]; isbn?: string[]; cover_i?: number};
type SearchWork = {author_name?: string[]; edition_key?: string[]; editions?: {docs?: SearchEdition[]}};

export async function searchOpenLibrary(term: string): Promise<Suggestion[]> {
  const number = isbn(term);
  const query = number ? "isbn:" + number : "(" + term.replace(/[+!(){}\[\]^"~*?:\\/&|\-]/g, "\\$&") + ")";
  const params = new URLSearchParams({
    q: query + " AND language:eng",
    lang: "en",
    limit: "7",
    fields: "author_name,edition_key,editions,editions.key,editions.title,editions.language,editions.publish_date,editions.isbn,editions.cover_i",
  });
  const found = await json<{docs?: SearchWork[]}>(`/search.json?${params}`);
  const confirmed: Suggestion[] = [];
  const unverified: {id: string; authors: string[]}[] = [];
  const seen = new Set<string>();

  for (const work of found?.docs ?? []) {
    const authors = (work.author_name ?? []).slice(0,15).map(name => clean(name,80)).filter(Boolean);
    const editions: SearchEdition[] = work.editions?.docs?.length
      ? work.editions.docs.slice(0,3)
      : (work.edition_key ?? []).slice(0,1).map(key => ({key}));
    for (const edition of editions) {
      const id = edition.key?.split("/").at(-1);
      if (!id || !/^OL\d{1,15}M$/.test(id) || seen.has(id)) continue;
      seen.add(id);
      const title = clean(edition.title,250);
      if (title && edition.language?.length) {
        if (!edition.language.every(isEnglishLanguage)) continue;
        confirmed.push({
          external_id: id, title, authors,
          cover_url: cover(edition.cover_i),
          edition: [edition.publish_date?.[0], edition.isbn?.[0]].filter(Boolean).join(" · "),
        });
      } else if (unverified.length < 3 && !edition.language?.some(language => !isEnglishLanguage(language))) {
        unverified.push({id, authors});
      }
    }
  }

  if (confirmed.length) return confirmed.slice(0,12);

  // Search sometimes omits edition-level fields. Confirm the language from the edition itself.
  const checked = await Promise.all(unverified.map(async ({id, authors}) => {
    const edition = await json<OpenBook>(`/books/${id}.json`);
    const title = clean(edition?.title,250);
    if (!title || !edition?.languages?.length || !edition.languages.every(language => isEnglishLanguage(language.key))) return [];
    return [{
      external_id: id, title, authors,
      cover_url: cover(edition.covers?.[0]),
      edition: [edition.publish_date, edition.isbn_13?.[0] ?? edition.isbn_10?.[0]].filter(Boolean).join(" · "),
    }];
  }));
  return checked.flat();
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

function isbn(value: unknown) {
  const input = clean(value, 60).replace(/[\s-]/g,"").toUpperCase();
  return /^(?:[0-9]{9}[0-9X]|[0-9]{13})$/.test(input) ? input : "";
}

type IsbnDbBook = {
  title?: unknown; authors?: unknown; isbn?: unknown; isbn13?: unknown; image?: unknown;
  date_published?: unknown; language?: unknown; edition?: unknown; publisher?: unknown; synopsis?: unknown; subjects?: unknown;
};

async function isbnDbJson(path: string) {
  const key = process.env.ISBNDB_API_KEY;
  if (!key) return null;
  try {
    const response = await fetch("https://api2.isbndb.com" + path, {
      headers: { Authorization: key, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(2800),
      next: { revalidate: 86400 },
    });
    return response.ok ? await response.json() as {books?: IsbnDbBook[]; book?: IsbnDbBook} : null;
  } catch { return null; }
}

function isbnDbMetadata(record: IsbnDbBook | undefined) {
  const title = clean(record?.title,250);
  if (!title || !record || !isEnglishLanguage(record.language)) return null;
  const isbn10 = isbn(record.isbn);
  const isbn13 = isbn(record.isbn13) || (isbn10.length === 13 ? isbn10 : "");
  if (!isbn10 && !isbn13) return null;
  const year = clean(record.date_published,100).match(/^([12][0-9]{3})(?:[-T]|$)/)?.[1];
  const authors = Array.isArray(record.authors) ? record.authors.slice(0,15).map((name: unknown) => clean(name,80)).filter(Boolean) : [];
  return {
    title, authors,
    isbn_10: isbn10.length === 10 ? isbn10 : null,
    isbn_13: isbn13.length === 13 ? isbn13 : null,
    language: clean(record.language,60),
    publication_year: year && Number(year) <= 2200 ? Number(year) : null,
    edition: clean(record.edition,100) || null,
    publisher: clean(record.publisher,120) || null,
    genres: Array.isArray(record.subjects) ? record.subjects.slice(0,20).map((subject: unknown) => clean(subject,80)).filter(Boolean) : [],
    description: clean(record.synopsis,4000) || null,
    cover_url: safeCover(clean(record.image,2048)),
  };
}

export async function searchIsbnDb(term: string): Promise<Suggestion[]> {
  const exact = isbn(term);
  const path = exact ? "/book/" + exact : "/books/" + encodeURIComponent(term) + "?page=1&pageSize=8";
  const payload = await isbnDbJson(path);
  const records = exact ? [payload?.book] : Array.isArray(payload?.books) ? payload.books : [];
  const suggestions: Suggestion[] = [];
  for (const record of records.slice(0,8)) {
    const metadata = isbnDbMetadata(record);
    const number = metadata?.isbn_13 ?? metadata?.isbn_10;
    if (!metadata || !number || suggestions.some(book => book.isbnDb?.isbn === number)) continue;
    const year = metadata.publication_year?.toString() ?? "";
    suggestions.push({
      title: metadata.title, authors: metadata.authors, cover_url: metadata.cover_url,
      edition: [year,number].filter(Boolean).join(" · "),
      isbnDb: { isbn:number, year, language:metadata.language, edition:metadata.edition ?? "", publisher:metadata.publisher ?? "" },
    });
  }
  return suggestions;
}

export async function fetchIsbnDbEdition(id: string) {
  if (!id || id !== isbn(id)) return null;
  const payload = await isbnDbJson("/book/" + id);
  const metadata = isbnDbMetadata(payload?.book);
  if (!metadata || (metadata.isbn_10 !== id && metadata.isbn_13 !== id)) return null;
  return {...metadata, authors: metadata.authors.length ? metadata.authors : ["Unknown author"], external_source:"isbndb", external_id:id};
}
