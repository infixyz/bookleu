import Link from "next/link";
import { BookOpen } from "lucide-react";
import { safeCover } from "@/lib/domain";
import type { ReactNode } from "react";
export type LibraryBook={id:string;title:string;authors:string[];cover_url?:string|null};
export function LibraryList({items,render}:{items:LibraryBook[];render?:(book:LibraryBook)=>ReactNode}) {
  if(!items.length) return <p className="muted">No books here yet.</p>;
  return <div className="stack">{items.map(book=><div className="row list-row" key={book.id}>
    <div className="cluster">{safeCover(book.cover_url)?<img className="mini-cover" src={safeCover(book.cover_url)!} alt="" loading="lazy"/>:<span className="mini-cover"><BookOpen size={21}/></span>}
    <div><Link href={"/search?q="+encodeURIComponent(book.title)}><strong>{book.title}</strong></Link><p className="muted">{book.authors.join(", ")}</p></div></div>
    {render?.(book)}
  </div>)}</div>;
}
