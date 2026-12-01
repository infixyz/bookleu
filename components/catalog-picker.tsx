"use client";
import { useEffect,useState } from "react";
import { BookOpen,Search } from "lucide-react";
import type { Suggestion } from "@/lib/catalog";
import { Button } from "./ui/button";
import { safeCover } from "@/lib/domain";
export function CatalogPicker() {
  const [query,setQuery]=useState("");
  const [picked,setPicked]=useState<Suggestion|null>(null);
  const [manual,setManual]=useState(false);
  const [items,setItems]=useState<Suggestion[]>([]);
  const [status,setStatus]=useState("");
  useEffect(()=>{
    if (manual||picked||query.trim().length<2) return;
    const abort=new AbortController();
    const timer=setTimeout(async()=>{
      setItems([]);setStatus("Searching the catalog…");
      try {
        const res=await fetch("/api/catalog?q="+encodeURIComponent(query),{signal:abort.signal});
        if (!res.ok) throw Error();
        const data=await res.json();
        setItems(data.suggestions);
        setStatus(data.suggestions.length?"":"No editions found. Try another search or enter the book manually.");
      } catch {if(!abort.signal.aborted)setStatus("The catalog is unavailable. Manual entry is available.");}
    },320);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[query,manual,picked]);
  return <section className="stack">
    <div className="row"><h3>Book details</h3><Button type="button" variant="ghost" onClick={()=>{setManual(!manual);setPicked(null);}}>{manual?"Search the catalog":"Enter manually"}</Button></div>
    {manual?<><div className="grid2">
      <label className="field">Title<input name="title" required maxLength={250}/></label><label className="field">Authors<input name="authors" placeholder="Separate authors with commas" required/></label>
      <label className="field">ISBN<input name="isbn" maxLength={20}/></label><label className="field">Edition<input name="edition" maxLength={100}/></label>
      <label className="field">Language<input name="language" maxLength={60}/></label><label className="field">Publication year<input type="number" name="year" min={1} max={2200}/></label>
      <label className="field">Publisher<input name="publisher" maxLength={120}/></label><label className="field">Genres<input name="genres" placeholder="Separate genres with commas"/></label>
    </div><label className="field">Book description<textarea name="book_description" maxLength={2000}/></label></>:picked?
    <div className="panel row"><div><strong>{picked.title}</strong><p className="muted">{picked.authors.join(", ")} {picked.edition&&" · "+picked.edition}</p></div>
      <Button type="button" variant="outline" onClick={()=>setPicked(null)}>Change</Button>
      <input type="hidden" name="book_id" value={picked.id??""}/><input type="hidden" name="external_id" value={picked.external_id??""}/>
    </div>:<>
    <label className="field">Search by title, author or ISBN<span className="search-input"><Search size={18}/><input value={query} maxLength={120} onChange={e=>{setQuery(e.target.value);setItems([]);setStatus("");}} placeholder="Search the book catalog" autoComplete="off"/></span></label>
    {status&&<p role="status" className="muted">{status}</p>}
    {!!items.length&&<ul className="stack catalog-results">{items.map(x=><li key={x.id??x.external_id}>
      <button type="button" className="catalog-item" onClick={()=>setPicked(x)}>{safeCover(x.cover_url)?<img src={safeCover(x.cover_url)!} alt="" loading="lazy"/>:<BookOpen size={25}/>}<span><strong>{x.title}</strong><br/><small>{x.authors.join(", ")} {x.edition&&" · "+x.edition}</small></span></button>
    </li>)}</ul>}
    </>}
  </section>;
}
