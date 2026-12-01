import Link from "next/link";
import { notFound } from "next/navigation";
import { UserRound } from "lucide-react";
import { session } from "@/lib/supabase";
import { neighborhoods } from "@/lib/domain";
import { LibraryList,type LibraryBook } from "@/components/library-list";
import { Operation } from "@/components/operation";
export default async function PublicProfile({params}:{params:Promise<{username:string}>}) {
  const { username }=await params;
  const {db,user}=await session();
  if(!db) notFound();
  const {data:p}=await db.from("profiles").select("*").eq("username",username).maybeSingle();
  if(!p) notFound();
  const [followers,following,follow,shelf,wishlist,count,reviews]=await Promise.all([
    db.from("follows").select("follower_id",{count:"exact",head:true}).eq("followed_id",p.id),
    db.from("follows").select("followed_id",{count:"exact",head:true}).eq("follower_id",p.id),
    user?db.from("follows").select("followed_id").eq("follower_id",user.id).eq("followed_id",p.id).maybeSingle():null,
    db.from("bookshelf_entries").select("books(id,title,authors,cover_url)").eq("user_id",p.id).eq("is_public",true).limit(100),
    p.wishlist_public?db.from("wishlists").select("books(id,title,authors,cover_url)").eq("user_id",p.id).limit(100):null,
    db.rpc("profile_exchange_count",{reader:p.id}),
    db.from("transaction_reviews").select("reviewer_id,rating,review").eq("reviewed_user_id",p.id).order("created_at",{ascending:false}).limit(20),
  ]);
  const next="/u/"+username;
  return <div className="shell page stack"><section className="panel stack"><div className="cluster">{p.avatar_url&&/^https?:\/\//.test(p.avatar_url)?<img className="avatar" alt="" src={p.avatar_url} referrerPolicy="no-referrer"/>:<span className="avatar"><UserRound/></span>}
    <div><h1>{p.display_name}</h1><p className="muted">@{username} · Joined {new Date(p.created_at).toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"})}</p></div></div>
    {p.location_id&&<p>{neighborhoods.find(n=>n[0]===p.location_id)?.[1]}</p>}{p.bio&&<p>{p.bio}</p>}
    <p className="muted">{followers.count??0} followers · {following.count??0} following · {count.data??0} completed exchanges</p>
    {user&&user.id!==p.id&&<div className="cluster"><Operation id={p.id} action={follow?.data?"unfollow":"follow"} next={next} button={follow?.data?"Unfollow":"Follow"}/>
      <details><summary className="button button-outline">Report profile</summary><Operation id={p.id} action="report" next={next} button="Submit report"><label className="field">Reason<textarea name="reason" required maxLength={1000}/></label></Operation></details></div>}
    {user?.id===p.id&&<Link className="button button-outline justify-self-start" href="/account/settings">Edit profile</Link>}
  </section>
  <section className="panel stack"><h2>Public bookshelf</h2><LibraryList items={(shelf.data??[]).map(x=>x.books as unknown as LibraryBook).filter(Boolean)}/></section>
  {p.wishlist_public&&<section className="panel stack"><h2>Wishlist</h2><LibraryList items={(wishlist?.data??[]).map(x=>x.books as unknown as LibraryBook).filter(Boolean)}/></section>}
  {!!reviews.data?.length&&<section className="panel stack"><h2>Completed exchange feedback</h2>{reviews.data.map((r,i)=><div className="list-row" key={r.reviewer_id+i}><strong>{r.rating}/5</strong> {r.review}</div>)}</section>}
  </div>;
}
