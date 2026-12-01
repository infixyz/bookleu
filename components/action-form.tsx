"use client";
import { useActionState } from "react";
import type { ReactNode } from "react";
import { preparePhoto } from "@/lib/image-upload";
import { browserDatabase } from "@/lib/browser";
import { Button } from "@/components/ui/button";
type State={error?:string;success?:string};
type Upload = { field: string; bucket: "book-photos" | "avatars"; max: number };
export function ActionForm({action,children,className="stack",upload}:{action:(state:State,data:FormData)=>Promise<State>;children:ReactNode;className?:string;upload?:Upload}) {
  const [state,submit,pending]=useActionState(async(previous:State, data:FormData)=>{
    if (!upload) return action(previous,data);
    const files=data.getAll(upload.field).filter((item):item is File=>item instanceof File && item.size>0);
    data.delete(upload.field);
    if (!files.length) return action(previous,data);
    if (files.length+data.getAll("keep_images").length>upload.max) return {error:"Too many photos selected."};
    const db=browserDatabase();
    const {data:{user}}=await db.auth.getUser();
    if (!user) return {error:"Sign in again to upload photos."};
    const paths:string[]=[];
    try {
      for (const file of files) {
        const photo=await preparePhoto(file);
        const path=user.id+"/"+crypto.randomUUID()+".webp";
        const {error}=await db.storage.from(upload.bucket).upload(path,photo,{contentType:"image/webp",cacheControl:"86400"});
        if(error) throw new Error("Image upload failed. Please try again.");
        paths.push(path);
        data.append("uploaded_"+upload.field,path);
      }
    } catch(error) {
      if(paths.length) await db.storage.from(upload.bucket).remove(paths);
      return {error:(error as Error).message};
    }
    const result=await action(previous,data);
    if(result.error) await db.storage.from(upload.bucket).remove(paths);
    return result;
  },{});
  return <form action={submit} className={className} aria-busy={pending}>
    <fieldset className={className} disabled={pending}>{children}</fieldset>
    {state.error && <p role="alert" className="error">{state.error}</p>}
    {state.success && <span role="status" className="muted">{state.success}</span>}
  </form>;
}
export function Submit({children,outline=false}:{children:ReactNode;outline?:boolean}) {
  return <div><Button variant={outline?"outline":"default"}>{children}</Button></div>;
}
