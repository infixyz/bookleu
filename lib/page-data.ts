import { redirect } from "next/navigation";
import { session } from "./supabase";
export async function requireAccount(next:string, onboarded=true) {
  const { db,user }=await session();
  if (!db||!user) redirect("/login?next="+encodeURIComponent(next));
  const {data:profile}=await db.from("profiles").select("*").eq("id",user.id).single();
  if (onboarded&&!profile?.username) redirect("/onboarding");
  return {db,user,profile};
}
