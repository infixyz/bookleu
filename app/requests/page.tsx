import Link from "next/link";
import { requireAccount } from "@/lib/page-data";
import { label,offers } from "@/lib/domain";
export default async function Requests({searchParams}:{searchParams:Promise<{kind?:string;status?:string;direction?:string}>}) {
  const {kind,status,direction}=await searchParams;
  const {db}=await requireAccount("/requests");
  const {data:access}=await db.rpc("request_access",{incoming_only:direction==="incoming"?true:direction==="outgoing"?false:null});
  const incoming=new Map((access??[]).map((row:{id:string;incoming:boolean})=>[row.id,row.incoming]));
  let query=db.from("requests").select("id,status,request_type,created_at,book_listings(books(title))").order("created_at",{ascending:false}).limit(100);
  if(offers.some(x=>x===kind)) query=query.eq("request_type",kind);
  if(status&&["pending","proposed","accepted","completed","declined","cancelled","disputed"].includes(status)) query=query.eq("status",status);
  const {data,error}=incoming.size?await query.in("id",[...incoming.keys()]):{data:[],error:null};
  return <div className="shell page page-narrow stack"><h1>My requests</h1><form className="panel cluster">
    <label className="field">Direction<select name="direction" defaultValue={direction??""}><option value="">All directions</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option></select></label>
    <label className="field">Offer<select name="kind" defaultValue={kind??""}><option value="">All offers</option>{offers.map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
    <label className="field">Status<select name="status" defaultValue={status??""}><option value="">All statuses</option>{["pending","proposed","accepted","completed","declined","cancelled","disputed"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label><button className="button button-outline self-end">Filter</button>
  </form><section className="panel stack">{error?<p role="alert">Requests could not be loaded.</p>:data?.length?data.map(r=><Link className="row list-row" key={r.id} href={"/requests/"+r.id}>
    <div><strong>{(r.book_listings as unknown as {books:{title:string}}|null)?.books?.title??"Book request"}</strong><p className="muted">{incoming.get(r.id)?"Incoming":"Outgoing"} · {label(r.request_type)}</p></div><span className="tag">{label(r.status)}</span>
  </Link>):<p className="muted">No requests match these filters.</p>}</section></div>;
}
