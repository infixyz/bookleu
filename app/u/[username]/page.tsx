import Link from "next/link";
import { notFound } from "next/navigation";
import { UserRound } from "lucide-react";
import { session } from "@/lib/supabase";
import { neighborhoods,offerLabels } from "@/lib/domain";
import { BookCards,type DiscoveryListing } from "@/components/cards";
import { LibraryList,type LibraryBook } from "@/components/library-list";
import { Operation } from "@/components/operation";
export default async function PublicProfile({params}:{params:Promise<{username:string}>}) {
  const { username }=await params;
  const {db,user}=await session();
  if(!db) notFound();
  const {data:p}=await db.from("profiles").select("*").eq("username",username).maybeSingle();
  if(!p) notFound();
  const [followers,following,follow,shelf,wishlist,listings,count,reviews]=await Promise.all([
    db.from("follows").select("follower_id",{count:"exact",head:true}).eq("followed_id",p.id),
    db.from("follows").select("followed_id",{count:"exact",head:true}).eq("follower_id",p.id),
    user?db.from("follows").select("followed_id").eq("follower_id",user.id).eq("followed_id",p.id).maybeSingle():null,
    db.from("bookshelf_entries").select("books(id,title,authors,cover_url)").eq("user_id",p.id).eq("is_public",true).limit(100),
    p.wishlist_public?db.from("wishlists").select("books(id,title,authors,cover_url)").eq("user_id",p.id).limit(100):null,
    db.from("book_listings").select("id,book_id,price,offers,condition,pickup_id,books(title,authors,cover_url),listing_images(storage_path,sort_order)").eq("owner_id",p.id).eq("status","active").order("created_at",{ascending:false}).limit(100),
    db.rpc("profile_exchange_count",{reader:p.id}),
    db.from("transaction_reviews").select("reviewer_id,rating,review").eq("reviewed_user_id",p.id).order("created_at",{ascending:false}).limit(20),
  ]);
  const items=(listings.data??[]).flatMap(x=>{
    const b=x.books as unknown as {title:string;authors:string[];cover_url:string|null}|null;
    if(!b)return [];
    return [{...x,...b,photo:x.listing_images.sort((a,b)=>a.sort_order-b.sort_order)[0]?.storage_path??null,
      pickup_label:neighborhoods.find(n=>n[0]===x.pickup_id)?.[1]??"",distance_km:null,saved:false}] as DiscoveryListing[];
  });
  const next="/u/"+username;
  return <div className="shell page stack"><section className="panel stack"><div className="cluster">{p.avatar_url&&/^https?:\/\//.test(p.avatar_url)?<img className="avatar" alt="" src={p.avatar_url} referrerPolicy="no-referrer"/>:<span className="avatar"><UserRound/></span>}
    <div><h1>{p.display_name}</h1><p className="muted">@{username} · Joined {new Date(p.created_at).toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"})}</p></div></div>
    {p.location_id&&<p>{neighborhoods.find(n=>n[0]===p.location_id)?.[1]}</p>}{p.bio&&<p>{p.bio}</p>}
    <p className="muted">{followers.count??0} followers · {following.count??0} following · {count.data??0} completed exchanges</p>
    {user&&user.id!==p.id&&<div className="cluster"><Operation id={p.id} action={follow?.data?"unfollow":"follow"} next={next} button={follow?.data?"Unfollow":"Follow"}/>
      <details><summary className="button button-outline">Report profile</summary><Operation id={p.id} action="report" next={next} button="Submit report"><label className="field">Reason<textarea name="reason" required maxLength={1000}/></label></Operation></details></div>}
    {user?.id===p.id&&<Link className="button button-outline justify-self-start" href="/account/settings">Edit profile</Link>}
  </section>
  {(["sale","swap","giveaway"] as const).map(x=><section className="panel stack" key={x}><h2>{x==="sale"?"Books for sale":x==="swap"?"Available to swap":"Giveaways"}</h2>
    {items.some(i=>i.offers.includes(x))?<BookCards items={items.filter(i=>i.offers.includes(x))}/>:<p className="muted">No {offerLabels[x].toLowerCase()} listings.</p>}</section>)}
  <section className="panel stack"><h2>Public bookshelf</h2><LibraryList items={(shelf.data??[]).map(x=>x.books as unknown as LibraryBook).filter(Boolean)}/></section>
  {p.wishlist_public&&<section className="panel stack"><h2>Wishlist</h2><LibraryList items={(wishlist?.data??[]).map(x=>x.books as unknown as LibraryBook).filter(Boolean)}/></section>}
  {!!reviews.data?.length&&<section className="panel stack"><h2>Completed exchange feedback</h2>{reviews.data.map((r,i)=><div className="list-row" key={r.reviewer_id+i}><strong>{r.rating}/5</strong> {r.review}</div>)}</section>}
  </div>;
}
