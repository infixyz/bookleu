import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDatabase } from "@/lib/supabase";
import { safePath } from "@/lib/domain";

export async function GET(request:Request) {
  const secret=process.env.CRON_SECRET;
  const credential=Buffer.from(request.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+(secret??""));
  if(!secret||credential.length!==expected.length||!timingSafeEqual(credential,expected)) return new Response(null,{status:401});
  const db=adminDatabase();
  const token=process.env.RESEND_API_KEY, from=process.env.RESEND_FROM, origin=process.env.APP_URL;
  if(!db||!token||!from||!origin) return NextResponse.json({error:"Email delivery is not configured."},{status:503});
  const now=new Date().toISOString();
  const {data:queue,error}=await db.from("email_outbox").select("notification_id,attempts,notifications(user_id,type,title,body,href)").is("sent_at",null).lte("next_attempt_at",now).lt("attempts",8).order("next_attempt_at").limit(20);
  if(error)return NextResponse.json({error:"Could not load email queue."},{status:503});
  let sent=0;
  for(const job of queue??[]) {
    const n=job.notifications as unknown as {user_id:string;type:string;title:string;body:string;href:string}|null;
    if(!n)continue;
    const wait=Math.min(3600,60*2**job.attempts);
    const claim=await db.from("email_outbox").update({attempts:job.attempts+1,next_attempt_at:new Date(Date.now()+wait*1000).toISOString()}).eq("notification_id",job.notification_id).eq("attempts",job.attempts).is("sent_at",null).select("notification_id").maybeSingle();
    if(!claim.data)continue;
    const [person,prefs]=await Promise.all([db.auth.admin.getUserById(n.user_id),db.from("user_settings").select("email_categories").eq("user_id",n.user_id).maybeSingle()]);
    if(person.error||prefs.error) continue;
    const user=person.data.user;
    if(!user?.email||!user.email_confirmed_at||!prefs.data?.email_categories.includes(n.type)) {
      await db.from("email_outbox").update({sent_at:now}).eq("notification_id",job.notification_id);
      continue;
    }
    try {
      const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json","Idempotency-Key":job.notification_id},
        body:JSON.stringify({from,to:[user.email],subject:n.title,text:n.body+"\n\n"+new URL(safePath(n.href),origin).href}),signal:AbortSignal.timeout(5000)});
      if(response.ok) {
        const result=await db.from("email_outbox").update({sent_at:now}).eq("notification_id",job.notification_id);
        if(!result.error) sent++;
      }
    } catch { /* The job remains queued for its next retry. */ }
  }
  return NextResponse.json({sent});
}
