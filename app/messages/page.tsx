import Link from "next/link";
import { requireAccount } from "@/lib/page-data";
export default async function Conversations() {
  const {db,user}=await requireAccount("/messages");
  const {data,error}=await db.from("conversations").select("id,transactions(requests(request_type,book_listings(books(title))) )").order("created_at",{ascending:false}).limit(75);
  const ids=data?.map(x=>x.id)??[];
  const unread=ids.length?await db.from("messages").select("conversation_id").in("conversation_id",ids).neq("sender_id",user.id).is("read_at",null):null;
  return <div className="shell page page-narrow stack"><h1>Messages</h1><section className="panel stack">
    {error?<p role="alert">Conversations could not be loaded.</p>:data?.length?data.map(c=>{
      const transaction=c.transactions as unknown as {requests:{book_listings:{books:{title:string}}}}|null;
      return <Link className="row list-row" href={"/messages/"+c.id} key={c.id}><strong>{transaction?.requests?.book_listings?.books?.title??"Exchange conversation"}</strong>{unread?.data?.some(m=>m.conversation_id===c.id)&&<span className="tag">Unread</span>}</Link>;
    }):<p className="muted">A private conversation opens when an exchange is accepted.</p>}
  </section></div>;
}
