"use client";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import type { BookSuggestion } from "@/lib/search-suggestions";
import { Button } from "./ui/button";

export function DiscoverySearch({path, term, filters}: {path: string; term: string; filters: string}) {
  const router = useRouter();
  const listId = useId();
  const [query,setQuery] = useState(term);
  const [focused,setFocused] = useState(false);
  const [highlight,setHighlight] = useState(-1);
  const [result,setResult] = useState<{query: string; items: BookSuggestion[]} | null>(null);
  const suggestions = result?.query === query ? result.items : [];
  const open = focused && suggestions.length > 0;

  useEffect(() => {
    if (!focused || query.trim().length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams(filters);
      params.set("q",query);
      try {
        const response = await fetch("/api/discover-suggestions?" + params, {signal:abort.signal});
        if (!response.ok || abort.signal.aborted) return;
        const {suggestions} = await response.json() as {suggestions: BookSuggestion[]};
        if (!abort.signal.aborted) setResult({query,items:suggestions});
      } catch { /* Submitting the search still works if suggestions are unavailable. */ }
    },280);
    return () => {clearTimeout(timer); abort.abort();};
  },[filters,focused,query]);

  function choose(book: BookSuggestion) {
    const params = new URLSearchParams(filters);
    params.set("q",book.title);
    setQuery(book.title);
    setFocused(false);
    router.push(path + "?" + params + "#discover");
  }

  return <form className="search-form" action={path + "#discover"}>
    <div className="search-autocomplete">
      <label className="search-input">
        <Search size={19}/>
        <input type="search" name="q" value={query} maxLength={120} autoComplete="off"
          role="combobox" aria-label="Search books and readers" aria-autocomplete="list" aria-expanded={open}
          aria-controls={open ? listId : undefined} aria-activedescendant={open && highlight>=0 ? listId+"-"+highlight : undefined}
          placeholder="Search titles, authors, ISBNs, or readers…"
          onFocus={() => setFocused(true)} onBlur={() => {setFocused(false);setHighlight(-1);}}
          onChange={event => {setQuery(event.target.value);setResult(null);setHighlight(-1);setFocused(true);}}
          onKeyDown={event => {
            if (event.key==="Escape" && open) {event.preventDefault();setFocused(false);setHighlight(-1);}
            if (!open) {
              if (event.key==="ArrowDown") setFocused(true);
              return;
            }
            if (event.key==="ArrowDown" || event.key==="ArrowUp") {
              event.preventDefault();
              const direction = event.key==="ArrowDown" ? 1 : -1;
              setHighlight(current => current<0 && direction<0 ? suggestions.length-1 : (current+direction+suggestions.length)%suggestions.length);
            }
            if (event.key==="Enter" && suggestions[highlight]) {
              event.preventDefault();choose(suggestions[highlight]);
            }
          }}
        />
      </label>
      {open && <ul id={listId} role="listbox" aria-label="Matching books" className="search-suggestions">
        {suggestions.map((book,index) => <li key={index} id={listId+"-"+index} role="option" aria-selected={highlight===index}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(book)}>
          <Search size={15}/><span><strong>{book.title}</strong><small>{book.authors.join(", ")}</small></span>
        </li>)}
      </ul>}
    </div>
    {[...new URLSearchParams(filters)].map(([name,value]) => <input key={name} type="hidden" name={name} value={value}/>)}
    <Button>Search</Button>
  </form>;
}
