import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/page-data";
import { label,priceLabel } from "@/lib/domain";
import { Operation,RatingFields } from "@/components/operation";
export default async function RequestDetail({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const next="/requests/"+id;
  const {db}=await requireAccount(next);
  const {data:r}=await db.from("requests").select("id,listing_id,request_type,status,asking_price,book_listings(books(title))").eq("id",id).maybeSingle();
  if(!r) notFound();
  const access=await db.rpc("request_access",{target:id}).single();
  const permissions=access.data as {incoming:boolean;counterpart:string|null}|null;
  if(!permissions) notFound();
  const owner=permissions.incoming;
  const other=permissions.counterpart;
  const canPropose=owner&&r.request_type==="swap"&&r.status==="pending";
  const [profile,proposal,transaction,options,history]=await Promise.all([
    other?db.from("profiles").select("display_name,username").eq("id",other).maybeSingle():null,
    db.from("swap_proposals").select("offered_listing_id,book_listings(books(title))").eq("request_id",id).maybeSingle(),
    db.from("transactions").select("*,conversations(id)").eq("request_id",id).maybeSingle(),
    canPropose?db.rpc("request_swap_options",{target:id}):null,
    db.from("transaction_events").select("id,event_type,created_at").eq("request_id",id).order("created_at"),
  ]);
  type Title={books:{title:string}|null};
  const title=(r.book_listings as unknown as Title|null)?.books?.title??"Book request";
  const swapTitle=(proposal.data?.book_listings as unknown as Title|null)?.books?.title;
  const transactionData=transaction.data;
  const conversation=transactionData?.conversations as unknown as {id:string}|{id:string}[]|null;
  const chat=Array.isArray(conversation)?conversation[0]?.id:conversation?.id;
  const pending=["pending","proposed"].includes(r.status);
  const canAccept=owner&&r.status==="pending"&&r.request_type!=="swap"||!owner&&r.status==="proposed"&&r.request_type==="swap";
  return <div className="shell page page-narrow stack">
    <Link href="/requests" className="muted">← My requests</Link>
    <section className="panel stack"><div className="cluster"><span className="tag">{label(r.request_type)}</span><span className="tag">{label(r.status)}</span></div><h1>{title}</h1>
    {profile?.data?.username&&<Link href={"/u/"+profile?.data.username}>{profile?.data.display_name} · @{profile?.data.username}</Link>}
    {swapTitle&&<p><strong>Proposed exchange</strong> · {swapTitle} for {title}</p>}
    {r.asking_price&&<p>{priceLabel(r.asking_price)} · Arrange payment directly with the reader. Bookleu does not guarantee payment or delivery.</p>}
    {canPropose&&(options?.data?.length?<Operation id={id} action="propose" next={next} button="Propose this exchange"><label className="field">Choose a book from the requester’s swap listings
      <select name="offered" defaultValue="" required><option value="" disabled>Choose a book</option>{options.data.map((x:{id:string;title:string})=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label></Operation>:
      <p className="muted">The requester has no available swap listings right now.</p>)}
    <div className="cluster">{canAccept&&<Operation id={id} action="accept" next={next} button={r.request_type==="swap"?"Accept exchange":"Accept request"}/>}
      {pending&&<><Operation id={id} action="decline" next={next} button="Decline" outline/><Operation id={id} action="cancel" next={next} button="Cancel request" outline/></>}
      {chat&&<Link className="button button-primary" href={"/messages/"+chat}>Open private chat</Link>}
    </div>
    {r.status==="accepted"&&transactionData&&<div className="stack">
      <p className="muted">{transactionData.owner_confirmed_at?"Owner confirmed. ":"Owner confirmation pending. "}{transactionData.requester_confirmed_at?"Requester confirmed.":"Requester confirmation pending."}</p>
      <div className="cluster">{!(owner?transactionData.owner_confirmed_at:transactionData.requester_confirmed_at)&&<Operation id={id} action="confirm" next={next} button="Confirm completion"/>}
      {!transactionData.owner_confirmed_at&&!transactionData.requester_confirmed_at&&<Operation id={id} action="cancel" next={next} button="Cancel exchange" outline/>}</div>
      <details><summary className="button button-outline">Report a transaction issue</summary><Operation id={id} action="dispute" next={next} button="Submit dispute"><label className="field">What happened?<textarea name="reason" required maxLength={1000}/></label></Operation></details>
    </div>}
    {r.status==="completed"&&transactionData&&<details><summary className="button button-outline">Leave transaction feedback</summary><Operation id={transactionData.id} action="transaction_review" next={next} button="Save feedback"><RatingFields/></Operation></details>}
    </section>
    <section className="panel stack"><h2>Activity</h2>{history.data?.map(e=><div className="row list-row" key={e.id}><span>{label(e.event_type)}</span><time dateTime={e.created_at}>{new Date(e.created_at).toLocaleString("en-NP",{timeZone:"Asia/Kathmandu"})}</time></div>)}</section>
  </div>;
}
