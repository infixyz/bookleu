"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Map as LeafletMap } from "leaflet";
import { neighborhoods } from "@/lib/domain";

type MapListing = { id:string; title:string; pickup_id:string };
export function ListingMap({items, origin}:{items:MapListing[];origin:string}) {
  const container=useRef<HTMLDivElement>(null);
  const instance=useRef<LeafletMap|null>(null);
  const [active,setActive]=useState<string|null>(null);
  const [unavailable,setUnavailable]=useState(false);
  const groups=useMemo(()=>neighborhoods.flatMap(([id,label,lat,lng])=>{
    const books=items.filter(book=>book.pickup_id===id);
    return books.length?[{id,label,lat,lng,books}]:[];
  }),[items]);

  useEffect(()=>{
    let disposed=false;
    void import("leaflet").then(L=>{
      if(disposed||!container.current||!groups.length) return;
      const map=L.map(container.current,{scrollWheelZoom:false,maxZoom:15});
      instance.current=map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).on("tileerror",()=>setUnavailable(true)).addTo(map);
      for(const group of groups) {
        const marker=L.marker([group.lat,group.lng],{
          icon:L.divIcon({className:"bookden-map-marker",html:String(group.books.length),iconSize:[35,35],iconAnchor:[18,35]}),
          title:group.label,alt:group.label,
        }).addTo(map);
        marker.on("click",()=>setActive(group.id));
      }
      const points=groups.map(g=>L.latLng(g.lat,g.lng));
      const chosen=neighborhoods.find(n=>n[0]===origin);
      if(chosen) points.push(L.latLng(chosen[2],chosen[3]));
      map.fitBounds(L.latLngBounds(points),{padding:[34,34],maxZoom:13});
    }).catch(()=>{if(!disposed)setUnavailable(true);});
    return ()=>{disposed=true;instance.current?.remove();instance.current=null;};
  },[groups,origin]);

  if(!groups.length) return <p className="muted">No matching neighborhoods for these listings.</p>;
  const current=groups.find(group=>group.id===active)??groups[0];
  return <section className="panel stack" aria-label="Map of listings">
    <p className="muted">Pins show approximate pickup neighborhoods for the listings on this page.</p>
    <div className="listing-map" ref={container} aria-label="Pickup neighborhood map"/>
    {unavailable&&<p role="status" className="muted">The map background is unavailable. You can still browse by neighborhood below.</p>}
    <label className="field">Pickup neighborhood<select value={current.id} onChange={e=>{
      const group=groups.find(item=>item.id===e.target.value);
      if(group){setActive(group.id);instance.current?.panTo([group.lat,group.lng]);}
    }}>{groups.map(group=><option key={group.id} value={group.id}>{group.label} ({group.books.length})</option>)}</select></label>
    <ul className="stack">{current.books.map(book=><li key={book.id}><Link className="pill" href={"/books/"+book.id}>{book.title}</Link></li>)}</ul>
  </section>;
}
