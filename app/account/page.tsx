import Link from "next/link";
import { requireAccount } from "@/lib/page-data";
import { signOut } from "@/app/actions";
import { label } from "@/lib/domain";
import { Button } from "@/components/ui/button";
export default async function Account() {
  const {db,user,profile}=await requireAccount("/account");
  const owned=await db.rpc("own_listings");
  const ids=(owned.data??[]).map((row:{id:string})=>row.id);
  const {data:listings}=ids.length?await db.from("book_listings").select("id,status,price,books(title)").in("id",ids).order("created_at",{ascending:false}).limit(100):{data:[]};
  return <div className="shell page page-narrow stack"><div className="row"><div><h1>{profile.display_name}</h1><p className="muted">@{profile.username}</p></div><form action={signOut}><Button variant="outline">Sign out</Button></form></div>
    <nav className="cluster" aria-label="Account">
      {Object.entries({"Public profile":"/u/"+profile.username,"My bookshelf":"/shelf","Wishlist":"/shelf?tab=wishlist","My requests":"/requests","My purchases":"/requests?kind=sale","My swaps":"/requests?kind=swap","My giveaways":"/requests?kind=giveaway","Messages":"/messages","Notifications":"/notifications","Settings":"/account/settings",...(user.app_metadata.role==="admin"&&{"Moderation":"/admin"})}).map(([name,href])=><Link key={name} className="pill" href={href}>{name}</Link>)}
    </nav>
    <section className="panel stack"><div className="row"><h2>My listings</h2><Link className="button button-primary" href="/listings/new">List a book</Link></div>
    {listings?.length?listings.map(x=><div className="row list-row" key={x.id}><Link href={"/books/"+x.id}><strong>{(x.books as unknown as {title:string}|null)?.title??"Book listing"}</strong></Link><span className="tag">{label(x.status)}</span>
      {x.status==="active"&&<Link className="button button-outline" href={"/listings/"+x.id+"/edit"}>Edit</Link>}</div>):<p className="muted">You haven’t listed a book yet.</p>}</section>
  </div>;
}
