import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/page-data";
import { ListingForm } from "@/components/listing-form";
export default async function Edit({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const {db,user}=await requireAccount("/listings/"+id+"/edit");
  const {data}=await db.from("book_listings").select("*,books(title),listing_images(storage_path,sort_order)").eq("id",id).eq("owner_id",user.id).eq("status","active").maybeSingle();
  if(!data) notFound();
  return <div className="shell page page-narrow stack"><h1>Edit listing</h1><ListingForm listing={data as never}/></div>;
}
