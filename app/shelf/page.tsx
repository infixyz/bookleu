import Link from "next/link";
import { addShelfBook } from "@/app/actions";
import { requireAccount } from "@/lib/page-data";
import { CatalogPicker } from "@/components/catalog-picker";
import { ActionForm,Submit } from "@/components/action-form";
import { Operation } from "@/components/operation";
import { LibraryList,type LibraryBook } from "@/components/library-list";
import { label } from "@/lib/domain";
export default async function Shelf({searchParams}:{searchParams:Promise<{tab?:string}>}) {
  const {tab}=await searchParams;
  const wishlist=tab==="wishlist", next=wishlist?"/shelf?tab=wishlist":"/shelf";
  const {db,user}=await requireAccount(next);
  const [entries,wishes]=await Promise.all([
    db.from("bookshelf_entries").select("book_id,reading_status,is_public,books(id,title,authors,cover_url)").eq("user_id",user.id),
    db.from("wishlists").select("book_id,books(id,title,authors,cover_url)").eq("user_id",user.id),
  ]);
  const current=wishlist?wishes:entries;
  return <div className="shell page page-narrow stack"><h1>{wishlist?"Wishlist":"My bookshelf"}</h1><div className="cluster"><Link className={"pill"+(!wishlist?" active":"")} href="/shelf">Bookshelf</Link><Link className={"pill"+(wishlist?" active":"")} href="/shelf?tab=wishlist">Wishlist</Link>
    {wishlist&&<Link className="pill" href="/?saved=yes#discover">Browse available wishlist books</Link>}</div>
    <section className="panel stack"><details><summary className="button button-primary">Add a book</summary><ActionForm action={addShelfBook}>
      <input type="hidden" name="destination" value={wishlist?"wishlist":"shelf"}/><CatalogPicker/><Submit>Add book</Submit></ActionForm></details>
      {current.error?<p role="alert">Could not load your collection.</p>:<LibraryList items={(current.data??[]).map(x=>x.books as unknown as LibraryBook).filter(Boolean)} render={b=>{
        const entry=entries.data?.find(x=>x.book_id===b.id);
        return wishlist?<Operation id={b.id} action="unwishlist" next={next} button="Remove" outline/>:
        <details><summary className="button button-outline">{label(entry?.reading_status??"owned")} · {entry?.is_public?"Public":"Private"}</summary>
          <Operation id={b.id} action="shelf" next={next} button="Save"><label className="field">Status<select name="reading_status" defaultValue={entry?.reading_status}>{["owned","reading","finished","want_to_read"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
          <label className="choice"><input type="checkbox" name="is_public" defaultChecked={entry?.is_public}/> Public entry</label></Operation>
          <Operation id={b.id} action="unshelf" next={next} button="Remove" outline/>
        </details>;
      }}/>}
    </section>
  </div>;
}
