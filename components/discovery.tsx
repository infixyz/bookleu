import { Suspense } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeftRight, BookOpen, Compass, Gift, MapPin, SlidersHorizontal, Tag } from "lucide-react";
import { setDiscovery } from "@/app/actions";
import { ListingMap } from "./listing-map";
import { BookCards, type DiscoveryListing } from "./cards";
import { LocationField } from "./location";
import { Button } from "./ui/button";
import { conditions,label,neighborhoods,offerLabels,sortLabels,sorts } from "@/lib/domain";
import { discoveryQuery, type Params } from "@/lib/discovery-search";
import { DiscoverySearch } from "./discovery-search";
export type { Params } from "@/lib/discovery-search";
type DiscoveryQuery = Awaited<ReturnType<typeof discoveryQuery>>;
type DiscoveryLink = (changes: Record<string,string>) => string;

function LoadingBooks() {
  return <div className="panel listing-loading" role="status">Loading books…</div>;
}

async function PreferredHeroLocation({query,href}: {query: Promise<DiscoveryQuery>; href: string}) {
  const {args:{area}} = await query;
  return <Link className="button hero-location" href={href}><MapPin size={17}/>{neighborhoods.find(n=>n[0]===area)?.[1]??"Set your location"}</Link>;
}

export function Discovery({params,searchPage=false}:{params:Params;searchPage?:boolean}) {
  const query = discoveryQuery(params);
  const path = searchPage ? "/search" : "/";
  const existing = new URLSearchParams();
  for (const [key,value] of Object.entries(params)) if (typeof value==="string" && value) existing.set(key,value.slice(0,120));
  const link: DiscoveryLink = changes => {
    const query = new URLSearchParams(existing);
    for (const [k,v] of Object.entries(changes)) {if(v)query.set(k,v);else query.delete(k);}
    return path+(query.size?"?"+query.toString():"");
  };
  const locationLink = link({location:"choose"})+"#location";
  return <div className="shell">
    {!searchPage && <section className="hero"><div className="eyebrow"><MapPin size={15}/> The neighborhood book marketplace</div>
      <h1>Good books.<br/><em>New chapters.</em></h1>
      <p>Discover, swap, and share secondhand books with readers near you.</p>
      <div className="hero-actions"><Link className="button button-accent" href="#discover">Explore books <ArrowDown size={16}/></Link>
      <Suspense fallback={<Link className="button hero-location" href={locationLink}><MapPin size={17}/>Set your location</Link>}>
        <PreferredHeroLocation query={query} href={locationLink}/>
      </Suspense></div>
    </section>}
    <Suspense fallback={<section id="discover" className="discovery"><LoadingBooks/></section>}>
      <DiscoveryContent query={query} searchPage={searchPage} link={link} locationLink={locationLink} path={path}/>
    </Suspense>
  </div>;
}

async function DiscoveryContent({query,searchPage,link,locationLink,path}:{
  query: Promise<DiscoveryQuery>; searchPage: boolean; link: DiscoveryLink; locationLink: string; path: string;
}) {
  const data = await query;
  const {db,str,args}=data;
  const {area,radius,ordering:sort,mode,quality,term,availability}=args;
  const areaLabel=neighborhoods.find(n=>n[0]===area)?.[1];
  const searchTerm=term.replace(/[%_]/g,"").trim();
  return <>
    {str("location")==="choose"&&<section className="panel stack mt-5" id="location"><h2>Find books near you</h2><p className="muted">Choose the neighborhood and distance you want to browse.</p>
      <form action={setDiscovery} className="stack"><input type="hidden" name="next" value={link({offset:""})}/><LocationField initial={area}/>
      <label className="field">Discovery radius (km)<input name="radius" type="number" min="1" max="250" required defaultValue={radius}/></label><div><Button>Confirm location</Button></div></form></section>}
    <section id="discover" className="discovery">
      <div className="section-head"><div><span className="eyebrow"><Compass size={15}/> Discover</span>
      {searchPage?<h1>Search Bookleu</h1>:<h2>Find your next read</h2>}
      <p>{areaLabel?`Browsing within ${radius} km of ${areaLabel}.`:"Browse books for sale, swap, or giveaway."}</p></div>
      <Link className="button button-outline" href={locationLink}><MapPin size={16}/>{areaLabel??"Choose location"}</Link></div>
      <DiscoverySearch key={term} path={path} term={term} filters={link({q:"",offset:"",location:""}).split("?")[1]??""}/>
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
      {db && searchTerm && <Suspense fallback={null}><MatchingReaders db={db} term={searchTerm}/></Suspense>}
      <Suspense fallback={<LoadingBooks/>}><ListingResults data={data} link={link} path={path}/></Suspense>
    </section>
  </>;
}

async function MatchingReaders({db,term}:{db: NonNullable<DiscoveryQuery["db"]>; term: string}) {
  const [byName,byUsername] = await Promise.all([
    db.from("profiles").select("username,display_name").not("username","is",null).ilike("display_name","%"+term+"%").limit(8),
    db.from("profiles").select("username,display_name").ilike("username","%"+term.replace(/^@/,"")+"%").limit(8),
  ]);
  const readers = [...new Map([...(byName.data??[]),...(byUsername.data??[])].map(r=>[r.username,r])).values()].slice(0,8);
  if (!readers.length) return null;
  return <section className="panel stack mb-4"><h3>Readers</h3><div className="cluster">
    {readers.map(r=><Link key={r.username} className="pill" href={"/u/"+r.username}>{r.display_name} · @{r.username}</Link>)}
  </div></section>;
}

async function ListingResults({data,link,path}:{data: DiscoveryQuery; link: DiscoveryLink; path: string}) {
  const {db,user,str,args} = data;
  const {area,term,page_offset:offset} = args;
  const results = await db?.rpc("discover_books",args);
  const items = (results?.data ?? []) as DiscoveryListing[];
  return <>
      {items.length?(str("view")==="map"?<ListingMap items={items.map(({id,title,pickup_id,photo,cover_url})=>({id,title,pickup_id,photo,cover_url}))} origin={area??""}/>:<BookCards items={items} viewer={!!user} next={link({})}/>):<div className="empty"><div><div className="empty-icon"><BookOpen size={26}/></div>
        <h3>{!db?"The shelves are still empty":results?.error?"Listings are unavailable":term?"No matching listings":"No books on this shelf yet"}</h3>
        <p>{!db?"Connect Supabase to browse and publish real listings.":results?.error?"Try again in a moment.":term?"Try a different title, author, or ISBN, or change your filters.":"Try a wider radius or list a book for another reader."}</p>
        {db&&!results?.error&&<Link className="button button-outline" href={term?path+"#discover":"/listings/new"}>{term?"Clear search":"List a book"}</Link>}</div></div>}
      {(offset>0||items.length===24)&&<div className="cluster mt-4">{offset>0&&<Link className="button button-outline" href={link({offset:String(Math.max(0,offset-24))})+"#discover"}>Previous</Link>}{items.length===24&&offset<2400&&<Link className="button button-outline" href={link({offset:String(offset+24)})+"#discover"}>Next page</Link>}</div>}
  </>;
}
