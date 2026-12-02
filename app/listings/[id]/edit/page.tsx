import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/page-data";
import { ListingForm } from "@/components/listing-form";
export default async function Edit({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const {db}=await requireAccount("/listings/"+id+"/edit");
  const owned=await db.rpc("own_listings",{target:id});
  if(!owned.data?.length) notFound();
  const {data}=await db.from("book_listings").select("id,description,offers,condition,pickup_id,delivery,price,swap_preferences,books(title,cover_url)").eq("id",id).eq("status","active").maybeSingle();
  if(!data) notFound();
  const photos=await db.rpc("own_listing_photos",{target:id});
  return <div className="shell page page-narrow stack"><h1>Edit listing</h1><ListingForm listing={{...data,listing_images:photos.data??[]} as never}/></div>;
}
