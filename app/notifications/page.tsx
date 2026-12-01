import Link from "next/link";
import { Operation } from "@/components/operation";
import { requireAccount } from "@/lib/page-data";
import { safePath } from "@/lib/domain";
export default async function Notifications() {
  const {db}=await requireAccount("/notifications");
  const {data,error}=await db.from("notifications").select("*").order("created_at",{ascending:false}).limit(100);
  const unread=data?.find(x=>!x.read_at);
  return <div className="shell page page-narrow stack"><div className="row"><h1>Notifications</h1>{unread&&<Operation id={unread.id} action="notice_all" next="/notifications" button="Mark all as read" outline/>}</div>
    <section className="panel stack">{error?<p role="alert">Notifications could not be loaded.</p>:data?.length?data.map(n=><article className="row list-row" key={n.id}><Link href={safePath(n.href)}><strong>{n.title}</strong><p className="muted">{n.body}</p>
    <time className="muted" dateTime={n.created_at}>{new Date(n.created_at).toLocaleString("en-NP",{timeZone:"Asia/Kathmandu"})}</time></Link>
    {!n.read_at&&<Operation id={n.id} action="notice" next="/notifications" button="Mark read" outline/>}</article>):<p className="muted">You’re all caught up.</p>}</section></div>;
}
