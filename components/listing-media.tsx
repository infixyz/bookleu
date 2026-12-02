"use client";

import { useState } from "react";
import type { Suggestion } from "@/lib/catalog";
import { safeCover } from "@/lib/domain";
import { CatalogPicker } from "./catalog-picker";

type ExistingMedia = {
  id: string;
  books: {title: string; cover_url: string | null} | null;
  listing_images: {id: string; storage_path: string; sort_order: number}[];
};

export function ListingMedia({listing}: {listing?: ExistingMedia}) {
  const [selected,setSelected] = useState<Suggestion|null>(null);
  const book = listing?.books ?? selected;
  const cover = safeCover(book?.cover_url);
  const photos = [...(listing?.listing_images ?? [])].sort((a,b) => a.sort_order-b.sort_order);
  return <>
    {listing ? <><input type="hidden" name="target" value={listing.id}/><h3>{listing.books?.title}</h3></>
      : <CatalogPicker onSelectionChange={setSelected}/>}
    <section className="panel stack" aria-label="Listing image">
      <h3>Listing image</h3>
      {cover && <figure className="cluster">
        <img className="catalog-cover-preview" src={cover} alt={"Catalog cover of "+book?.title}/>
        <figcaption>
          <strong>Catalog cover ready</strong>
          <p className="muted">You can publish with this cover without uploading a file. Photos you upload or keep take precedence.</p>
        </figcaption>
      </figure>}
      {!cover && <p className="muted">{book ? "This edition has no catalog cover. Upload at least one photo of your copy."
        : "When a catalog cover is available, it appears here. Upload a photo if you’re entering your book manually."}</p>}
      {!!photos.length && <div className="photo-strip">{photos.map(photo => <label className="stack" key={photo.id}>
        <img src={"/api/photos/"+photo.id} alt="Existing copy photo"/>
        <span className="choice"><input type="checkbox" name="keep_images" value={photo.storage_path} defaultChecked/> Keep</span>
      </label>)}</div>}
      <label className="field">{cover ? "Upload your own photos instead (optional)" : "Upload photos of your copy"}
        <input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="listing-photo-help"/>
      </label>
      <p className="muted" id="listing-photo-help">Up to five JPG, PNG or WebP photos, 5 MB each.</p>
    </section>
  </>;
}
