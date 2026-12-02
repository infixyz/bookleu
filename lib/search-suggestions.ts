export type BookSuggestion = {title: string; authors: string[]};

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

export function rankBookSuggestions(rows: BookSuggestion[], term: string) {
  const query = normalize(term);
  const titles = new Map<string, BookSuggestion>();
  for (const {title, authors} of rows) {
    const key = [title, ...authors].map(normalize).join("\n");
    if (!titles.has(key)) titles.set(key, {title, authors});
  }
  function match({title, authors}: BookSuggestion) {
    if (!query) return 0;
    const name = normalize(title);
    if (name === query) return 4;
    if (name.startsWith(query)) return 3;
    if (name.includes(query)) return 2;
    return authors.some(author => normalize(author).includes(query)) ? 1 : 0;
  }
  return [...titles.values()].sort((a,b) => match(b)-match(a)).slice(0,7);
}
