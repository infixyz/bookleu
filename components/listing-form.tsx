import { archiveListing,saveListing } from "@/app/actions";
import { ActionForm,Submit } from "./action-form";
import { CatalogPicker } from "./catalog-picker";
import { LocationField } from "./location";
import { conditions,label,offers,offerLabels,safeCover } from "@/lib/domain";
type Existing={id:string;description:string;offers:string[];condition:string;pickup_id:string;delivery:boolean;price:number|null;swap_preferences:string;listing_images:{id:string;storage_path:string;sort_order:number}[];books:{title:string;cover_url:string|null}|null};
export function ListingForm({listing,initialArea}:{listing?:Existing;initialArea?:string}) {
  const catalogCover = safeCover(listing?.books?.cover_url);
  return <div className="stack">
    <section className="panel"><ActionForm action={saveListing} upload={{field:"images",bucket:"book-photos",max:5}}>
      {listing?<><input type="hidden" name="target" value={listing.id}/><h3>{listing.books?.title}</h3>
        {catalogCover && <div className="cluster"><img className="catalog-cover-preview" src={catalogCover} alt={"Catalog cover of "+listing.books?.title}/><span className="tag">Catalog cover</span></div>}
      </>:<CatalogPicker previewCover/>}
      <div className="stack"><label className="field">Photos of your copy<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple/></label>
      <p className="muted">Bookleu uses the catalog cover by default. Upload JPG, PNG or WebP photos to show your copy instead. If there’s no catalog cover, add at least one photo. Limit five photos, up to 5 MB each.</p>
      {!!listing?.listing_images?.length&&<div className="photo-strip">{listing.listing_images.sort((a,b)=>a.sort_order-b.sort_order).map(x=><label className="stack" key={x.storage_path}>
        <img src={"/api/photos/"+x.id} alt="Existing copy photo"/><span className="choice"><input type="checkbox" name="keep_images" value={x.storage_path} defaultChecked/> Keep</span>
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
