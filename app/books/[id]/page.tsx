import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, MapPin } from "lucide-react";
import { session } from "@/lib/supabase";
import { label,neighborhoods,offerLabels,priceLabel,safeCover } from "@/lib/domain";
import { Operation,RatingFields } from "@/components/operation";
export default async function BookDetail({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const {db,user}=await session();
  if(!db) notFound();
  const {data:l}=await db.from("book_listings").select("id,book_id,condition,description,offers,price,pickup_id,delivery,swap_preferences,status,books(title,authors,description,cover_url,edition,language,publisher,publication_year,isbn_10,isbn_13),listing_images(id,sort_order)").eq("id",id).maybeSingle();
  if(!l||!l.books) notFound();
  const book=l.books as unknown as {title:string;authors:string[];description:string|null;cover_url:string|null;edition:string|null;language:string|null;publisher:string|null;publication_year:number|null;isbn_10:string|null;isbn_13:string|null};
  const images=(l.listing_images as {id:string;sort_order:number}[]).sort((a,b)=>a.sort_order-b.sort_order).map(i=>"/api/photos/"+i.id);
  const image=images[0] ?? safeCover(book.cover_url);
  const [wishlist,reviews,owned]=await Promise.all([user?db.from("wishlists").select("book_id").eq("user_id",user.id).eq("book_id",l.book_id).maybeSingle():null,
    db.from("book_reviews").select("rating,review,reviewer_id,profiles(display_name)").eq("book_id",l.book_id).order("created_at",{ascending:false}).limit(20),
    user?db.rpc("own_listings",{target:id}):null,
    user?db.rpc("record_view",{target:id}):null,
  ]);
  const next="/books/"+id;
  return <div className="shell page stack">
    <Link className="muted" href="/#discover">← Discover books</Link>
    <div className="detail-grid"><div className="stack">
      {image?<figure>
        <img className={"detail-photo"+(images.length?"":" catalog-image")} src={image} alt={(images.length?"Physical copy of ":"Catalog cover of ")+book.title}/>
        {!images.length && <figcaption className="muted">Catalog cover</figcaption>}
      </figure>:<div className="card-image detail-photo"><BookOpen size={50}/></div>}
      {images.length>1&&<div className="photo-strip">{images.slice(1).map((img,i)=><a href={img} key={img} target="_blank" rel="noreferrer"><img src={img} alt={"Copy photo "+(i+2)}/></a>)}</div>}
    </div><section className="panel stack">
      <div className="cluster">{(l.offers as (keyof typeof offerLabels)[]).map(x=><span className="tag" key={x}>{offerLabels[x]}</span>)}<span className="tag">{label(l.status)}</span></div>
      <h1>{book.title}</h1><p className="muted">{book.authors.join(", ")}</p>
      {l.price&&<strong>{priceLabel(l.price)}</strong>}
      <div className="cluster"><MapPin size={17}/>{neighborhoods.find(n=>n[0]===l.pickup_id)?.[1]} · {label(l.condition)}{l.delivery&&" · Delivery available"}</div>
      <p>{l.description}</p>
      {l.swap_preferences&&<p><strong>Swap preferences</strong><br/>{l.swap_preferences}</p>}
      {l.status==="active"&&(!!owned?.data?.length?<Link className="button button-primary justify-self-start" href={"/listings/"+id+"/edit"}>Edit listing</Link>:
        user?<div className="cluster">{(l.offers as string[]).map(x=><Operation key={x} id={id} action="request" next={next} button={x==="sale"?"Request to buy":x==="swap"?"Request swap":"Request book"}><input type="hidden" name="kind" value={x}/></Operation>)}</div>:
        <Link className="button button-primary justify-self-start" href={"/login?next="+encodeURIComponent(next)}>Sign in to request</Link>)}
      {l.offers.includes("sale")&&<p className="muted">Payment and delivery are arranged directly with the reader. Bookleu does not guarantee either.</p>}
      {user&&<Operation id={l.book_id} action={wishlist?.data?"unwishlist":"wishlist"} next={next} button={wishlist?.data?"Remove from wishlist":"Save to wishlist"} outline/>}
    </section></div>
    <div className="detail-grid"><section className="panel stack"><h2>About this edition</h2>
      <p className="muted">{[book.edition,book.publisher,book.publication_year,book.language,book.isbn_13??book.isbn_10].filter(Boolean).join(" · ")||"Edition details unavailable."}</p>{book.description&&<p>{book.description}</p>}
      {user&&<details><summary className="button button-outline">Add to bookshelf</summary><Operation id={l.book_id} action="shelf" next={next} button="Save to bookshelf"><ShelfFields/></Operation></details>}
    </section><section className="panel stack"><h2>Reader reviews</h2>
      {reviews.data?.length?reviews.data.map(r=><div className="list-row" key={r.reviewer_id}><strong>{r.rating}/5</strong><p>{r.review}</p></div>):<p className="muted">No reviews yet.</p>}
      {user&&<details><summary className="button button-outline">Write a review</summary><Operation id={l.book_id} action="book_review" next={next} button="Save review"><RatingFields/></Operation></details>}
    </section></div>
  </div>;
}
function ShelfFields() {
  return <><label className="field">Reading status<select name="reading_status">{["owned","reading","finished","want_to_read"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
    <label className="choice"><input type="checkbox" name="is_public"/> Show on my public bookshelf</label></>;
}
