import { BookOpen } from "lucide-react";
import { signIn } from "@/app/actions";
import { configured } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { safePath } from "@/lib/domain";
export default async function Login({searchParams}:{searchParams:Promise<{next?:string;error?:string}>}) {
  const {next,error}=await searchParams;
  return <div className="shell page page-narrow"><section className="panel stack">
    <span className="eyebrow"><BookOpen size={16}/> Bookleu</span><h1>Welcome, reader.</h1>
    <p className="muted">Sign in to list books, save your favorites, and arrange exchanges with nearby readers.</p>
    {!configured && <p className="message-banner">Sign-in is unavailable until Supabase is configured.</p>}
    {configured && error && <p className="error" role="alert">{error==="oauth_session"
      ?"Your Google sign-in session could not be found. Start again on this exact website address in the same browser."
      :"Google sign-in could not be completed. Please try again."}</p>}
    <form action={signIn}><input type="hidden" name="next" value={safePath(next??null)}/><Button disabled={!configured}>Continue with Google</Button></form>
  </section></div>;
}
