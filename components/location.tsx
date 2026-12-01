"use client";
import { useState } from "react";
import { LocateFixed } from "lucide-react";
import { neighborhoods,nearestNeighborhood } from "@/lib/domain";
import { Button } from "@/components/ui/button";
export function LocationField({initial="",browser=true}:{initial?:string;browser?:boolean}) {
  const [area,setArea]=useState(initial);
  const [status,setStatus]=useState("");
  function locate() {
    if (!navigator.geolocation) {setStatus("Choose your neighborhood from the list.");return;}
    setStatus("Waiting for location permission…");
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const nearest=nearestNeighborhood(coords.latitude,coords.longitude);
      if (nearest) setArea(nearest);
      setStatus(nearest?"Check the suggested neighborhood, then save to confirm.":"No supported neighborhood found nearby. Choose an area manually.");
    },()=>setStatus("Location was unavailable. You can choose your neighborhood manually."),{timeout:10000,maximumAge:0,enableHighAccuracy:false});
  }
  return <div className="stack">
    <label className="field">Neighborhood<select name="area" required value={area} onChange={e=>setArea(e.target.value)}><option value="">Choose a neighborhood</option>{neighborhoods.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    {browser&&<div><Button type="button" variant="outline" onClick={locate}><LocateFixed size={16}/> Use my location</Button></div>}
    {status&&<p className="muted" role="status">{status}</p>}
  </div>;
}
