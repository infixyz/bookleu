import { applyAction } from "@/app/actions";
import { ActionForm,Submit } from "./action-form";
import type { ReactNode } from "react";
export function Operation({id,action,next,button,children,outline}:{id:string;action:string;next:string;button:string;children?:ReactNode;outline?:boolean}) {
  return <ActionForm action={applyAction}><input type="hidden" name="id" value={id}/><input type="hidden" name="action" value={action}/><input type="hidden" name="next" value={next}/>
  {children}<Submit outline={outline}>{button}</Submit></ActionForm>;
}
export function RatingFields() {
  return <><label className="field">Rating<select name="rating" defaultValue="5">{[5,4,3,2,1].map(x=><option key={x}>{x}</option>)}</select></label>
    <label className="field">Review<textarea name="review" maxLength={500}/></label></>;
}
