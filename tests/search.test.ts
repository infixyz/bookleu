import test from "node:test";
import assert from "node:assert/strict";
import { rankBookSuggestions } from "../lib/search-suggestions.ts";
import { fetchIsbnDbEdition, searchIsbnDb, searchOpenLibrary } from "../lib/catalog.ts";

test("marketplace suggestions rank title prefixes first and collapse duplicate copies", () => {
  const books = [
    {title:"The Great Gatsby",authors:["F. Scott Fitzgerald"]},
    {title:"Great Expectations",authors:["Charles Dickens"]},
    {title:"Great Expectations",authors:["Charles Dickens"]},
    {title:"A GREAT Day",authors:["A Reader"]},
  ];
  assert.deepEqual(rankBookSuggestions(books,"great").map(book => book.title), ["Great Expectations","The Great Gatsby","A GREAT Day"]);
});

test("Open Library verifies missing edition metadata using a fresh timeout", async (t) => {
  const signals: (AbortSignal | null | undefined)[] = [];
  t.mock.method(globalThis,"fetch",async (input: string,options: RequestInit) => {
    signals.push(options.signal);
    const url = new URL(input);
    if (url.pathname === "/books/OL12345M.json") {
      return Response.json({title:"The Little Prince",languages:[{key:"/languages/eng"}]});
    }
    if (url.pathname === "/books/OL12346M.json") {
      return Response.json({title:"Le Petit Prince",languages:[{key:"/languages/fre"}]});
    }
    assert.equal(url.searchParams.get("lang"),"en");
    assert.match(url.searchParams.get("q") ?? "",/AND language:eng$/);
    return Response.json({docs:[
      {title:"Le Petit Prince",author_name:["Antoine de Saint-Exupéry"],editions:{docs:[]},edition_key:["OL12345M"]},
      {title:"Le Petit Prince",author_name:["Antoine de Saint-Exupéry"],edition_key:["OL12346M"]},
    ]});
  });
  const found = await searchOpenLibrary("Little Prince");
  assert.deepEqual(found.map(book=>[book.external_id,book.title]),[["OL12345M","The Little Prince"]]);
  assert.equal(new Set(signals).size,3);
  assert.ok(signals.every(signal => signal instanceof AbortSignal && !signal.aborted));
});

test("Open Library uses the English edition title and drops translated or unverified editions", async (t) => {
  t.mock.method(globalThis,"fetch",async () => Response.json({docs:[{
    title:"Le Petit Prince",author_name:["Antoine de Saint-Exupéry"],
    editions:{docs:[
      {key:"/books/OL12345M",title:"Le Petit Prince",language:["fre"]},
      {key:"/books/OL12346M",title:"The Little Prince",language:["eng"]},
      {key:"/books/OL12347M",title:"El principito"},
    ]},
  }]}));
  const found = await searchOpenLibrary("Little Prince");
  assert.deepEqual(found.map(book=>book.title),["The Little Prince"]);
});

test("ISBNdb fallback authenticates on the server and maps edition fields", async (t) => {
  const original = process.env.ISBNDB_API_KEY;
  process.env.ISBNDB_API_KEY = "server-test-key";
  t.after(() => {
    if (original === undefined) delete process.env.ISBNDB_API_KEY;
    else process.env.ISBNDB_API_KEY = original;
  });
  const requests: URL[] = [];
  t.mock.method(globalThis,"fetch",async (url: string,options: RequestInit) => {
    const requested = new URL(url);
    requests.push(requested);
    assert.equal(new Headers(options.headers).get("Authorization"),"server-test-key");
    assert.equal(options.redirect,"error");
    const book = {title:"The Little Prince",authors:["Antoine de Saint-Exupéry"],isbn13:"9780156012195",date_published:"2000-05-15",publisher:"Harcourt",language:"en",image:"https://images.isbndb.com/covers/21/95/9780156012195.jpg"};
    return Response.json(requested.pathname.startsWith("/book/") ? {book} : {books:[book,book,{...book,title:"Le Petit Prince",isbn13:"9782070612758",language:"fr"},{...book,isbn13:"9780470040896",language:null}]});
  });
  const title = await searchIsbnDb("The Little Prince");
  const exact = await searchIsbnDb("978-0-15-601219-5");
  assert.equal(title.length,1);
  assert.deepEqual(title,exact);
  assert.equal(requests[0]?.pathname,"/books/The%20Little%20Prince");
  assert.equal(requests[1]?.pathname,"/book/9780156012195");
  assert.equal(title[0]?.isbnDb?.year,"2000");
  assert.equal(title[0]?.isbnDb?.publisher,"Harcourt");
  assert.equal(title[0]?.cover_url,"https://images.isbndb.com/covers/21/95/9780156012195.jpg");
  assert.equal((await fetchIsbnDbEdition("9780156012195"))?.cover_url,title[0]?.cover_url);
  assert.equal(await fetchIsbnDbEdition("9780470040896"),null);
  assert.ok(!JSON.stringify(title).includes("server-test-key"));
});
