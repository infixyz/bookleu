import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Bell, Compass, Heart, Library, Mail, MapPin, Moon, Plus, Search, UserRound } from "lucide-react";
import { session } from "@/lib/supabase";
import { ThemeButton } from "@/components/theme";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "BookDen — Find books near you", template: "%s · BookDen" },
  description: "Discover, swap and share secondhand books with readers in your neighborhood.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { db, user } = await session();
  const notice = user && db ? await db.from("notifications").select("id",{head:true,count:"exact"}).is("read_at",null) : null;
  return <html lang="en" suppressHydrationWarning><body>
    <script dangerouslySetInnerHTML={{__html:"try{document.documentElement.dataset.theme=localStorage.getItem('bookden-theme')||'light'}catch{}"}} />
    <header className="site-header"><div className="shell header-inner">
      <Link className="brand" href="/" aria-label="BookDen home"><span className="brand-icon"><BookOpen size={23}/></span>BookDen<span className="brand-dot">.</span></Link>
      <nav className="desktop-nav" aria-label="Main">
        <Link className="nav-active" href="/"><Compass size={16}/> Discover</Link>
        <Link href="/search"><Search size={16}/> Search</Link>
        <Link href="/shelf"><Library size={16}/> My Bookshelf</Link>
        {user && <Link href="/requests">Requests</Link>}
      </nav>
      <div className="header-actions">
        <ThemeButton icon={<Moon size={18}/>}/>
        {user ? <><Link aria-label="Messages" className="icon-button header-private" href="/messages"><Mail size={19}/></Link>
        <Link aria-label={notice?.count ? "Unread notifications" : "Notifications"} className="icon-button header-private" href="/notifications"><Bell size={19}/>{!!notice?.count && <i className="notice-dot"/>}</Link>
        <Link href="/account" className="icon-button header-private" aria-label="Profile"><UserRound size={19}/></Link></> :
        <Link className="login-link" href="/login">Sign in</Link>}
        <Link className="button button-primary add-link" href="/listings/new"><Plus size={17}/> List a book</Link>
      </div>
    </div></header>
    <main>{children}</main>
    <footer className="site-footer"><div className="shell footer-inner">
      <Link href="/" className="brand"><span className="brand-icon"><BookOpen size={19}/></span>BookDen<span className="brand-dot">.</span></Link>
      <span>Good books deserve another chapter.</span>
      <div><Link href="/?location=choose"><MapPin size={16}/> Change location</Link><Link href="/shelf?tab=wishlist"><Heart size={16}/> Wishlist</Link></div>
    </div></footer>
    <nav className="mobile-nav" aria-label="Mobile">
      <Link href="/"><Compass size={20}/>Discover</Link><Link href="/search"><Search size={20}/>Search</Link>
      <Link href="/listings/new"><Plus size={21}/>Add Book</Link><Link href="/messages"><Mail size={20}/>Messages</Link><Link href="/account"><UserRound size={20}/>Profile</Link>
    </nav>
  </body></html>;
}
