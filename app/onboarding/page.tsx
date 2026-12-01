import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/profile-form";
import { requireAccount } from "@/lib/page-data";
export default async function Onboarding() {
  const {db,user,profile}=await requireAccount("/onboarding",false);
  if (profile?.username) redirect("/account");
  const {data:settings}=await db.from("user_settings").select("*").eq("user_id",user.id).single();
  return <div className="shell page page-narrow stack"><h1>Make yourself at home.</h1><p className="muted">Set up your reader profile and choose where to discover books.</p>
  <section className="panel">{profile&&settings?<ProfileForm profile={profile} settings={settings} onboarding/>:<p role="alert">Your profile could not be loaded. Check the Supabase migrations.</p>}</section></div>;
}
