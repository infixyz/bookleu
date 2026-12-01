"use client";
import { useEffect,useRef,useState } from "react";
import { browserDatabase } from "@/lib/browser";
import { Button } from "./ui/button";
type Message={id:string;sender_id:string;body:string;created_at:string;read_at:string|null};
export function Chat({id,user,initial,active}:{id:string;user:string;initial:Message[];active:boolean}) {
  const [rows,setRows]=useState(initial);
  const [text,setText]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);
  const [live,setLive]=useState(false);
  const [db]=useState(browserDatabase);
  const feed=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let mounted=true;
    const refresh=async()=>{
      const {data}=await db.from("messages").select("id,sender_id,body,created_at,read_at").eq("conversation_id",id).order("created_at",{ascending:false}).limit(100);
      if(mounted&&data) setRows([...data].reverse());
    };
    const channel=db.channel("bookden-chat-"+id)
      .on("postgres_changes",{event:"*",schema:"public",table:"messages",filter:"conversation_id=eq."+id},payload=>{
        void refresh();
        if(payload.eventType==="INSERT"&&payload.new.sender_id!==user) void db.rpc("mark_messages",{target:id});
      }).subscribe(state=>{
        if(mounted) setLive(state==="SUBSCRIBED");
        if(state==="SUBSCRIBED") {void refresh();void db.rpc("mark_messages",{target:id});}
      });
    void db.rpc("mark_messages",{target:id});
    const timer=setInterval(()=>{void refresh();void db.rpc("mark_messages",{target:id});},15000);
    return ()=>{mounted=false;clearInterval(timer);void db.removeChannel(channel);};
  },[db,id,user]);
  useEffect(()=>{if(feed.current)feed.current.scrollTop=feed.current.scrollHeight;},[rows.length]);
  return <div className="stack">
    <p className="muted">{live?"Live updates connected":"Checking for messages"}</p>
    <div className="chat-feed" ref={feed} role="log" aria-label="Conversation messages">
    {!rows.length&&<p className="muted">No messages yet.</p>}
    {rows.map(m=><div className={"bubble"+(m.sender_id===user?" mine":"")} key={m.id}>{m.body}
      <small><time dateTime={m.created_at}>{new Date(m.created_at).toLocaleString("en-NP",{timeZone:"Asia/Kathmandu",dateStyle:"short",timeStyle:"short"})}</time>{m.sender_id===user&&m.read_at?" · Read":""}</small></div>)}
    </div>
    {active&&<form className="stack" onSubmit={async e=>{
      e.preventDefault();if(!text.trim()||pending)return;setPending(true);setError("");
      try {
        const result=await db.rpc("send_message",{target:id,content:text.trim()});
        if(result.error) {setError("Message could not be sent. Check whether chat is still available.");return;}
        setText("");
        const {data}=await db.from("messages").select("id,sender_id,body,created_at,read_at").eq("id",result.data).maybeSingle();
        if(data) setRows(current=>current.some(x=>x.id===data.id)?current:[...current.slice(-99),data]);
      } catch {setError("Message could not be sent.");} finally {setPending(false);}
    }}>
      <label className="field">Message<textarea value={text} onChange={e=>setText(e.target.value)} required maxLength={2000}/></label>
      {error&&<p className="error" role="alert">{error}</p>}<div><Button disabled={pending}>Send message</Button></div>
    </form>}
  </div>;
}
