import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/page-data";
import { Operation } from "@/components/operation";
export default async function Moderation() {
  const {db,user}=await requireAccount("/admin");
  if(user.app_metadata.role!=="admin") notFound();
  const {data,error}=await db.from("reports").select("*").order("created_at",{ascending:false}).limit(100);
  return <div className="shell page page-narrow stack"><h1>Moderation</h1><section className="panel stack">
    {error?<p role="alert">Reports could not be loaded.</p>:data?.length?data.map(r=><article key={r.id} className="stack list-row"><div className="row"><span className="tag">{r.status}</span><time dateTime={r.created_at}>{new Date(r.created_at).toLocaleString("en-NP",{timeZone:"Asia/Kathmandu"})}</time></div>
    <p>{r.reason}</p><p className="muted">Reporter {r.reporter_id}<br/>Reported reader {r.reported_user_id}{r.transaction_id&&<><br/>Transaction {r.transaction_id}</>}</p>
    {r.status==="open"&&<div className="cluster"><Operation id={r.id} action="moderate" next="/admin" button="Close report" outline/>
    {r.transaction_id&&<details><summary className="button button-outline">Resolve disputed exchange</summary><p className="muted">Cancel the exchange and return the reserved books to availability.</p>
      <Operation id={r.transaction_id} action="release_dispute" next="/admin" button="Cancel and release books"/></details>}</div>}</article>):<p className="muted">No reports to review.</p>}
    <Link href="/account">Back to account</Link></section></div>;
}
