import test from "node:test";
import assert from "node:assert/strict";
import { rankBookSuggestions } from "../lib/search-suggestions.ts";
import { searchIsbnDb, searchOpenLibrary } from "../lib/catalog.ts";

test("marketplace suggestions rank title prefixes first and collapse duplicate copies", () => {
  const books = [
    {title:"The Great Gatsby",authors:["F. Scott Fitzgerald"]},
    {title:"Great Expectations",authors:["Charles Dickens"]},
    {title:"Great Expectations",authors:["Charles Dickens"]},
    {title:"A GREAT Day",authors:["A Reader"]},
  ];
  assert.deepEqual(rankBookSuggestions(books,"great").map(book => book.title), ["Great Expectations","The Great Gatsby","A GREAT Day"]);
});

test("Open Library uses a fresh request timeout and accepts work edition keys", async (t) => {
  const signals: (AbortSignal | null | undefined)[] = [];
  t.mock.method(globalThis,"fetch",async (_url: string,options: RequestInit) => {
    signals.push(options.signal);
    return Response.json({docs:[{title:"Seto Dharti",author_name:["Amar Neupane"],editions:{docs:[]},edition_key:["OL12345M"]}]});
  });
  const first = await searchOpenLibrary("Seto");
  await searchOpenLibrary("Dharti");
  assert.equal(first[0]?.external_id,"OL12345M");
  assert.ok(signals.every(signal => signal instanceof AbortSignal && !signal.aborted));
  assert.notEqual(signals[0],signals[1]);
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
    const book = {title:"The Little Prince",authors:["Antoine de Saint-Exupéry"],isbn13:"9780156012195",date_published:"2000-05-15",publisher:"Harcourt",language:"en"};
    return Response.json(requested.pathname.startsWith("/book/") ? {book} : {books:[book,book]});
  });
  const title = await searchIsbnDb("The Little Prince");
  const exact = await searchIsbnDb("978-0-15-601219-5");
  assert.equal(title.length,1);
  assert.deepEqual(title,exact);
  assert.equal(requests[0]?.pathname,"/books/The%20Little%20Prince");
  assert.equal(requests[1]?.pathname,"/book/9780156012195");
  assert.equal(title[0]?.isbnDb?.year,"2000");
  assert.equal(title[0]?.isbnDb?.publisher,"Harcourt");
  assert.ok(!JSON.stringify(title).includes("server-test-key"));
});
