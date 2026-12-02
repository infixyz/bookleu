import Link from "next/link";
import { BookOpen, Heart, MapPin } from "lucide-react";
import { label, offerLabels, priceLabel, safeCover } from "@/lib/domain";
import { ActionForm } from "./action-form";
import { applyAction } from "@/app/actions";
export type DiscoveryListing={id:string;book_id:string;title:string;authors:string[];cover_url:string|null;photo:string|null;price:number|null;offers:(keyof typeof offerLabels)[];condition:string;pickup_label:string;pickup_id:string;distance_km:number|null;saved:boolean};
export function BookCards({items,viewer=false,next="/"}:{items:DiscoveryListing[];viewer?:boolean;next?:string}) {
  return <div className="cards">{items.map(x=>{
    const image=x.photo?"/api/photos/"+x.photo:safeCover(x.cover_url);
    return <article className="card" key={x.id}><Link href={"/books/"+x.id}>
      <div className="card-image">{image?<img className={x.photo?undefined:"catalog-image"} src={image} alt="" loading="lazy"/>:<BookOpen size={40}/>}</div>
      <div className="card-body"><div className="cluster">{image&&!x.photo&&<span className="tag">Catalog cover</span>}{x.offers.map(o=><span key={o} className="tag">{offerLabels[o]}</span>)}</div>
      <h3>{x.title}</h3><p>{x.authors.join(", ")}</p>
      {x.price&&<strong>{priceLabel(x.price)}</strong>}
      <p className="cluster"><MapPin size={14}/>{x.distance_km==null?x.pickup_label:`${Number(x.distance_km).toFixed(1)} km away`}</p><p>{label(x.condition)}</p></div></Link>
      {viewer&&<div className="save-wrap"><ActionForm action={applyAction}><input type="hidden" name="id" value={x.book_id}/><input type="hidden" name="action" value={x.saved?"unwishlist":"wishlist"}/><input type="hidden" name="next" value={next}/>
      <button className="icon-button save" aria-label={x.saved?"Remove from wishlist":"Save to wishlist"}><Heart size={17} fill={x.saved?"currentColor":"none"}/></button></ActionForm></div>}
    </article>;
  })}</div>;
}
