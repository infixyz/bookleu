import { requireAccount } from "@/lib/page-data";
import { ProfileForm } from "@/components/profile-form";
import { ActionForm, Submit } from "@/components/action-form";
import { deleteAccount } from "@/app/actions";
export default async function Settings() {
  const {db,user,profile}=await requireAccount("/account/settings");
  const {data:settings}=await db.from("user_settings").select("*").eq("user_id",user.id).single();
  return <div className="shell page page-narrow stack"><h1>Account settings</h1>
    <section className="panel">{settings?<ProfileForm profile={profile} settings={settings} onboarding={false}/>:<p role="alert">Settings could not be loaded.</p>}</section>
    <section className="panel stack"><h2>Delete account</h2><p className="muted">This removes your public profile and closes your account. Exchange records and private conversation history are retained for other participants and moderation.</p>
      <ActionForm action={deleteAccount}><label className="field">Type DELETE to confirm<input name="confirm" required/></label><Submit>Delete my account</Submit></ActionForm>
    </section>
  </div>;
}
