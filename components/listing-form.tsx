import { archiveListing,saveListing } from "@/app/actions";
import { ActionForm,Submit } from "./action-form";
import { CatalogPicker } from "./catalog-picker";
import { LocationField } from "./location";
import { conditions,label,offers,offerLabels,publicImage } from "@/lib/domain";
type Existing={id:string;description:string;offers:string[];condition:string;pickup_id:string;delivery:boolean;price:number|null;swap_preferences:string;listing_images:{storage_path:string;sort_order:number}[];books:{title:string}|null};
export function ListingForm({listing,initialArea}:{listing?:Existing;initialArea?:string}) {
  return <div className="stack">
    <section className="panel"><ActionForm action={saveListing} upload={{field:"images",bucket:"book-photos",max:5}}>
      {listing?<><input type="hidden" name="target" value={listing.id}/><h3>{listing.books?.title}</h3></>:<CatalogPicker/>}
      <div className="stack"><label className="field">Photos of this physical copy<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple required={!listing}/></label>
      <p className="muted">Add one to five JPG, PNG or WebP images, up to 5 MB each.</p>
      {!!listing?.listing_images?.length&&<div className="photo-strip">{listing.listing_images.sort((a,b)=>a.sort_order-b.sort_order).map(x=><label className="stack" key={x.storage_path}>
        <img src={publicImage("book-photos",x.storage_path)!} alt="Existing copy photo"/><span className="choice"><input type="checkbox" name="keep_images" value={x.storage_path} defaultChecked/> Keep</span>
      </label>)}</div>}</div>
      <label className="field">Condition<select name="condition" defaultValue={listing?.condition??"good"}>{conditions.map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
      <label className="field">Description<textarea name="description" maxLength={2000} defaultValue={listing?.description}/></label>
      <fieldset className="stack"><legend>How are you offering this book?</legend><div className="cluster">
        {offers.map(x=><label className="choice" key={x}><input type="checkbox" name="offers" value={x} defaultChecked={listing?.offers.includes(x)??x==="sale"}/>{offerLabels[x]}</label>)}
      </div></fieldset>
      <div className="grid2"><label className="field">Sale price (NPR)<input name="price" type="number" min={1} max={1000000} defaultValue={listing?.price??undefined}/></label>
      <label className="field">Swap preferences<input name="swap_preferences" maxLength={500} defaultValue={listing?.swap_preferences}/></label></div>
      <LocationField initial={listing?.pickup_id??initialArea??""}/>
      <label className="choice"><input type="checkbox" name="delivery" defaultChecked={listing?.delivery}/> Delivery available</label>
      <Submit>{listing?"Save changes":"Publish listing"}</Submit>
    </ActionForm></section>
    {listing&&<section className="panel"><ActionForm action={archiveListing}><input type="hidden" name="target" value={listing.id}/><Submit outline>Archive listing</Submit></ActionForm></section>}
  </div>;
}
