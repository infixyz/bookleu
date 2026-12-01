import { requireAccount } from "@/lib/page-data";
import { ListingForm } from "@/components/listing-form";
export default async function NewListing() {
  const {db,user}=await requireAccount("/listings/new");
  const {data}=await db.from("user_settings").select("location_id").eq("user_id",user.id).single();
  return <div className="shell page page-narrow stack"><h1>List a book</h1><p className="muted">Find the right edition and show readers the physical copy you’re offering.</p><ListingForm initialArea={data?.location_id}/></div>;
}
