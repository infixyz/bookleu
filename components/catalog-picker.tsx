"use client";
import { useEffect,useState } from "react";
import { BookOpen,Search } from "lucide-react";
import type { Suggestion } from "@/lib/catalog";
import { Button } from "./ui/button";
import { safeCover } from "@/lib/domain";
export function CatalogPicker({previewCover=false}:{previewCover?: boolean}) {
  const [query,setQuery]=useState("");
  const [picked,setPicked]=useState<Suggestion|null>(null);
  const [manual,setManual]=useState(false);
  const [prefill,setPrefill]=useState<Suggestion|null>(null);
  const [items,setItems]=useState<Suggestion[]>([]);
  const [status,setStatus]=useState("");
  useEffect(()=>{
    if (manual||picked||query.trim().length<2) return;
    const abort=new AbortController();
    const timer=setTimeout(async()=>{
      setItems([]);setStatus("Searching the catalog…");
      try {
        const res=await fetch("/api/catalog?q="+encodeURIComponent(query),{signal:abort.signal});
        if (!res.ok) {
          if(res.status===429) {setStatus("Too many catalog searches. Wait a minute or enter the book manually."); return;}
          throw Error();
        }
        const data=await res.json();
        if(abort.signal.aborted) return;
        setItems(data.suggestions);
        setStatus(data.suggestions.length?"":"No English editions found. Try another search or enter the book manually.");
      } catch {if(!abort.signal.aborted)setStatus("The catalog is unavailable. Manual entry is available.");}
    },320);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[query,manual,picked]);
  const cover = previewCover ? safeCover(picked?.cover_url) : null;
  return <section className="stack">
    <div className="row"><h3>Book details</h3><Button type="button" variant="ghost" onClick={()=>{setPrefill(!manual && picked?.isbnDb ? picked : null);setManual(!manual);setPicked(null);}}>{manual?"Search the catalog":"Enter manually"}</Button></div>
    {manual?<>{prefill&&<p className="muted">Check the details from ISBNdb before continuing.</p>}<div className="grid2">
      <label className="field">Title<input name="title" defaultValue={prefill?.title} required maxLength={250}/></label><label className="field">Authors<input name="authors" defaultValue={prefill?.authors.join(", ")} placeholder="Separate authors with commas" required/></label>
      <label className="field">ISBN<input name="isbn" defaultValue={prefill?.isbnDb?.isbn} maxLength={20}/></label><label className="field">Edition<input name="edition" defaultValue={prefill?.isbnDb?.edition} maxLength={100}/></label>
      <label className="field">Language<input name="language" defaultValue={prefill?.isbnDb?.language} maxLength={60}/></label><label className="field">Publication year<input type="number" name="year" defaultValue={prefill?.isbnDb?.year} min={1} max={2200}/></label>
      <label className="field">Publisher<input name="publisher" defaultValue={prefill?.isbnDb?.publisher} maxLength={120}/></label><label className="field">Genres<input name="genres" placeholder="Separate genres with commas"/></label>
    </div><label className="field">Book description<textarea name="book_description" maxLength={2000}/></label></>:picked?
    <div className="panel row"><div className="cluster">
      {cover && <img className="catalog-cover-preview" src={cover} alt={"Catalog cover of "+picked.title}/>}
      <div><strong>{picked.title}</strong><p className="muted">{picked.authors.join(", ")} {picked.edition&&" · "+picked.edition}</p>
      {cover && <span className="tag">Catalog cover</span>}</div>
    </div>
      <Button type="button" variant="outline" onClick={()=>setPicked(null)}>Change</Button>
      <input type="hidden" name="book_id" value={picked.id??""}/><input type="hidden" name="external_id" value={picked.external_id??""}/><input type="hidden" name="isbndb_id" value={picked.isbnDb?.isbn??""}/>
    </div>:<>
    <label className="field">Search by title, author or ISBN<span className="search-input"><Search size={18}/><input value={query} maxLength={120} onChange={e=>{setQuery(e.target.value);setItems([]);setStatus("");}} placeholder="Search for an English edition" autoComplete="off"/></span></label>
    {status&&<p role="status" className="muted">{status}</p>}
    {!!items.length&&<ul className="stack catalog-results">{items.map(x=><li key={x.id??x.external_id??x.isbnDb?.isbn}>
      <button type="button" className="catalog-item" onClick={()=>setPicked(x)}>{safeCover(x.cover_url)?<img src={safeCover(x.cover_url)!} alt="" loading="lazy"/>:<BookOpen size={25}/>}<span><strong>{x.title}</strong><br/><small>{x.authors.join(", ")} {x.edition&&" · "+x.edition}{x.isbnDb&&" · ISBNdb"}</small></span></button>
    </li>)}</ul>}
    </>}
  </section>;
}
