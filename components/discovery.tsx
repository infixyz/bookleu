import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowDown, ArrowLeftRight, BookOpen, Compass, Gift, MapPin, Search, SlidersHorizontal, Tag } from "lucide-react";
import { setDiscovery } from "@/app/actions";
import { ListingMap } from "./listing-map";
import { BookCards, type DiscoveryListing } from "./cards";
import { LocationField } from "./location";
import { Button } from "./ui/button";
import { conditions,label,neighborhoods,offers,offerLabels,sortLabels,sorts } from "@/lib/domain";
import { session } from "@/lib/supabase";
export type Params = Record<string,string|string[]|undefined>;
export async function Discovery({params,searchPage=false}:{params:Params;searchPage?:boolean}) {
  const {db,user}=await session();
  const jar=await cookies();
  const settings=user&&db?(await db.from("user_settings").select("location_id,discovery_sort,radius_km").eq("user_id",user.id).maybeSingle()).data:null;
  const str=(key:string)=>typeof params[key]==="string"?(params[key] as string).slice(0,120):"";
  const valid=<T extends string>(x:string,list:readonly T[])=>list.find(v=>v===x);
  const area=settings?.location_id||jar.get("bookden-area")?.value||"";
  const radius=Math.min(250,Math.max(1,Number(str("radius")||settings?.radius_km||jar.get("bookden-radius")?.value||15)||15));
  const sort=valid(str("sort")||settings?.discovery_sort||jar.get("bookden-sort")?.value||"",sorts)??"nearest";
  const mode=valid(str("mode"),offers), quality=valid(str("quality"),conditions), term=str("q");
  const availability=valid(str("availability"),["active","sold","swapped","given_away"] as const)??"active";
  const offset=Math.min(2400,Math.max(0,Math.floor(Number(str("offset"))||0)));
  const path=searchPage?"/search":"/";
  const existing=new URLSearchParams();
  for(const key of Object.keys(params)) if(str(key)) existing.set(key,str(key));
  const link=(changes:Record<string,string>)=>{
    const query=new URLSearchParams(existing);
    for(const [k,v] of Object.entries(changes)) {if(v)query.set(k,v);else query.delete(k);}
    return path+(query.size?"?"+query.toString():"");
  };
  const locationLink=link({location:"choose"})+"#location";
  const searchTerm=term.replace(/[%_]/g,"").trim();
  const [results,byName,byUsername]=await Promise.all([
    db?.rpc("discover_books",{area:area||null,radius:Math.round(radius),ordering:sort,term,mode:mode??null,category:str("genre"),book_language:str("language"),
      quality:quality??null,minimum:Number(str("min"))||null,maximum:Number(str("max"))||null,author:str("author"),page_offset:offset,availability,saved_only:str("saved")==="yes"}),
    db&&searchTerm?db.from("profiles").select("username,display_name").not("username","is",null).ilike("display_name","%"+searchTerm+"%").limit(8):null,
    db&&searchTerm?db.from("profiles").select("username,display_name").ilike("username","%"+searchTerm.replace(/^@/,"")+"%").limit(8):null,
  ]);
  const readers=[...new Map([...(byName?.data??[]),...(byUsername?.data??[])].map(r=>[r.username,r])).values()].slice(0,8);
  const items=(results?.data??[]) as DiscoveryListing[];
  const areaLabel=neighborhoods.find(n=>n[0]===area)?.[1];
  return <div className="shell">
    {!searchPage&&<section className="hero"><div className="eyebrow"><MapPin size={15}/> The neighborhood book marketplace</div>
      <h1>Good books.<br/><em>New chapters.</em></h1>
      <p>Discover, swap, and share secondhand books with readers near you.</p>
      <div className="hero-actions"><Link className="button button-accent" href="#discover">Explore books <ArrowDown size={16}/></Link>
      <Link className="button hero-location" href={locationLink}><MapPin size={17}/>{areaLabel??"Set your location"}</Link></div>
    </section>}
    {str("location")==="choose"&&<section className="panel stack mt-5" id="location"><h2>Find books near you</h2><p className="muted">Choose the neighborhood and distance you want to browse.</p>
      <form action={setDiscovery} className="stack"><input type="hidden" name="next" value={link({offset:""})}/><LocationField initial={area}/>
      <label className="field">Discovery radius (km)<input name="radius" type="number" min="1" max="250" required defaultValue={radius}/></label><div><Button>Confirm location</Button></div></form></section>}
    <section id="discover" className="discovery">
      <div className="section-head"><div><span className="eyebrow"><Compass size={15}/> Discover</span>
      {searchPage?<h1>Search Bookleu</h1>:<h2>Find your next read</h2>}
      <p>{areaLabel?`Browsing within ${radius} km of ${areaLabel}.`:"Browse books for sale, swap, or giveaway."}</p></div>
      <Link className="button button-outline" href={locationLink}><MapPin size={16}/>{areaLabel??"Choose location"}</Link></div>
      <form className="search-form" action={path+"#discover"}><label className="search-input"><Search size={19}/><input type="search" name="q" aria-label="Search books and readers" defaultValue={term} maxLength={120} placeholder="Search titles, authors, ISBNs, or readers…"/></label>
      {[...existing].filter(([k])=>!["q","offset","location"].includes(k)).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<Button>Search</Button></form>
      <div className="filters"><div className="tabs">
        <Link className={"pill"+(!mode?" active":"")} href={link({mode:"",offset:""})+"#discover"}><BookOpen size={14}/> All books</Link>
        {([[ "sale",Tag ],[ "swap",ArrowLeftRight ],[ "giveaway",Gift ]] as const).map(([kind,Icon])=><Link key={kind} className={"pill"+(mode===kind?" active":"")} href={link({mode:kind,offset:""})+"#discover"}><Icon size={14}/> {offerLabels[kind]}</Link>)}
      </div>
      <form className="filter-tools" action={setDiscovery}><input type="hidden" name="next" value={link({offset:"",location:""})}/><label className="sr-only" htmlFor="sort">Sort listings</label><select id="sort" name="sort" defaultValue={sort}>{sorts.map(x=><option key={x} value={x}>{sortLabels[x]}</option>)}</select><Button variant="outline">Sort</Button></form></div>
      <div className="cluster mb-3" aria-label="Listing view"><Link className={"pill"+(str("view")!=="map"?" active":"")} href={link({view:""})+"#discover"}>Grid</Link><Link className={"pill"+(str("view")==="map"?" active":"")} href={link({view:"map"})+"#discover"}>Map</Link></div>
      <details className="filter-panel"><summary className="button button-outline"><SlidersHorizontal size={16}/> More filters</summary>
        <form action={path+"#discover"} className="panel stack mt-2">
        {["q","mode","sort","view","saved"].map(k=>str(k)&&<input key={k} type="hidden" name={k} value={str(k)}/>)}
        <div className="grid2">
          <label className="field">Radius (km)<input name="radius" type="number" min={1} max={250} defaultValue={radius}/></label>
          <label className="field">Condition<select name="quality" defaultValue={quality??""}><option value="">Any condition</option>{conditions.map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
          {["genre","language","author"].map(k=><label className="field" key={k}>{label(k)}<input name={k} defaultValue={str(k)} maxLength={100}/></label>)}
          <label className="field">Availability<select name="availability" defaultValue={availability}>{["active","sold","swapped","given_away"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
          <label className="field">Min price (NPR)<input type="number" name="min" min={1} defaultValue={str("min")}/></label>
          <label className="field">Max price (NPR)<input type="number" name="max" min={1} defaultValue={str("max")}/></label>
        </div><div className="cluster"><Button>Apply filters</Button><Link className="button button-ghost" href={path+"#discover"}>Clear filters</Link></div></form>
      </details>
      {!!readers.length&&<section className="panel stack mb-4"><h3>Readers</h3><div className="cluster">{readers.map(r=><Link key={r.username} className="pill" href={"/u/"+r.username}>{r.display_name} · @{r.username}</Link>)}</div></section>}
      {items.length?(str("view")==="map"?<ListingMap items={items.map(({id,title,pickup_id})=>({id,title,pickup_id}))} origin={area}/>:<BookCards items={items} viewer={!!user} next={link({})}/>):<div className="empty"><div><div className="empty-icon"><BookOpen size={26}/></div>
        <h3>{!db?"The shelves are still empty":results?.error?"Listings are unavailable":term?"No matching listings":"No books on this shelf yet"}</h3>
        <p>{!db?"Connect Supabase to browse and publish real listings.":results?.error?"Try again in a moment.":term?"Try a different title, author, or ISBN, or change your filters.":"Try a wider radius or list a book for another reader."}</p>
        {db&&!results?.error&&<Link className="button button-outline" href={term?path+"#discover":"/listings/new"}>{term?"Clear search":"List a book"}</Link>}</div></div>}
      {(offset>0||items.length===24)&&<div className="cluster mt-4">{offset>0&&<Link className="button button-outline" href={link({offset:String(Math.max(0,offset-24))})+"#discover"}>Previous</Link>}{items.length===24&&offset<2400&&<Link className="button button-outline" href={link({offset:String(offset+24)})+"#discover"}>Next page</Link>}</div>}
    </section>
  </div>;
}
