import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/page-data";
import { Chat } from "@/components/chat";
import { Operation } from "@/components/operation";
import { label } from "@/lib/domain";
export default async function Conversation({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const next="/messages/"+id;
  const {db,user}=await requireAccount(next);
  const {data:c}=await db.from("conversations").select("id,transactions(id,status,requests(id,request_type,book_listings(books(title))))").eq("id",id).maybeSingle();
  const t=c?.transactions as unknown as {id:string;status:string;requests:{id:string;request_type:string;book_listings:{books:{title:string}}|null}}|null;
  if(!c||!t?.requests) notFound();
  const r=t.requests;
  const access=await db.rpc("request_access",{target:r.id}).single();
  const other=(access.data as {counterpart:string|null}|null)?.counterpart;
  if(!other) notFound();
  const [messages,block]=await Promise.all([
    db.from("messages").select("id,sender_id,body,created_at,read_at").eq("conversation_id",id).order("created_at",{ascending:false}).limit(100),
    db.from("blocks").select("blocked_id").eq("blocker_id",user.id).eq("blocked_id",other).maybeSingle(),
  ]);
  return <div className="shell page page-narrow stack"><Link href="/messages" className="muted">← Messages</Link>
    <section className="panel stack"><div className="row"><div><span className="tag">{label(r.request_type)} · {label(t.status)}</span><h1>{r.book_listings?.books?.title??"Exchange chat"}</h1></div><Link href={"/requests/"+r.id} className="button button-outline">View request</Link></div>
      <Chat key={id} id={id} user={user.id} initial={[...(messages.data??[])].reverse()} active={t.status==="accepted"&&!block.data}/>
      <div className="cluster"><Operation id={other} action={block.data?"unblock":"block"} next={next} button={block.data?"Unblock reader":"Block reader"} outline/>
      <details><summary className="button button-outline">Report reader</summary><Operation id={other} action="report" next={next} button="Submit report"><input type="hidden" name="transaction" value={t.id}/><label className="field">Reason<textarea name="reason" maxLength={1000} required/></label></Operation></details></div>
    </section></div>;
}
