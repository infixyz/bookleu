import { z } from "zod";
import { adminDatabase,database } from "@/lib/supabase";

export async function GET(_request: Request, {params}: {params: Promise<{id:string}>}) {
  const {id}=await params;
  if (!z.uuid().safeParse(id).success) return new Response(null,{status:404});
  const db=await database();
  const admin=adminDatabase();
  if (!db||!admin) return new Response(null,{status:404});
  const visible=await db.from("listing_images").select("id").eq("id",id).maybeSingle();
  if (!visible.data) return new Response(null,{status:404});
  const photo=await admin.from("listing_images").select("storage_path").eq("id",id).maybeSingle();
  if (!photo.data) return new Response(null,{status:404});
  const {data}=await admin.storage.from("book-photos").download(photo.data.storage_path);
  if (!data || !["image/webp","image/jpeg","image/png"].includes(data.type)) return new Response(null,{status:404});
  return new Response(data,{headers:{"Content-Type":data.type,"Cache-Control":"private, max-age=300","X-Content-Type-Options":"nosniff"}});
}
