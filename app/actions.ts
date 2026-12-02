"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminDatabase, database, oauthNextCookie, session } from "@/lib/supabase";
import { conditions, neighborhoods, offers, safePath, sorts, publicImage } from "@/lib/domain";
import { fetchEdition, fetchIsbnDbEdition } from "@/lib/catalog";

type Feedback = { error?: string; success?: string };
const uuid = z.uuid();
const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const split = (text: string) => text.split(",").map(x => x.trim()).filter(Boolean).slice(0,15).map(x => x.slice(0,80));
const area = z.string().refine(x => neighborhoods.some(n => n[0] === x));
function feedback(error: {message: string;code?:string} | null): Feedback {
  if (!error) return { success: "Saved." };
  if (error.code === "23505") return { error: "That already exists. Choose another value or check your existing requests." };
  return { error: error.code === "P0001" ? error.message : "This change could not be saved. Check your details and try again." };
}
async function account(next = "/account") {
  const { db, user } = await session();
  if (!db || !user) redirect("/login?next=" + encodeURIComponent(next));
  return { db, user };
}
async function reader(next: string) {
  const { db, user } = await account(next);
  const profile = await db.from("profiles").select("username").eq("id",user.id).single();
  if (!profile.data?.username) redirect("/onboarding");
  return { db, user };
}

export async function signIn(form: FormData) {
  const db = await database();
  const origin = process.env.APP_URL || "http://localhost:3000";
  if (!db) redirect("/login?error=unconfigured");
  const callback = new URL("/auth/callback", origin);
  const { data } = await db.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.href },
  });
  if (!data.url) redirect("/login?error=oauth");
  const jar = await cookies();
  jar.set(oauthNextCookie, safePath(value(form,"next")), {
    path: "/", httpOnly: true, secure: callback.protocol === "https:", sameSite: "lax", maxAge: 600,
  });
  redirect(data.url);
}
export async function signOut() {
  await (await database())?.auth.signOut();
  redirect("/");
}

export async function setDiscovery(form: FormData) {
  const jar = await cookies();
  const location = area.safeParse(value(form,"area"));
  const radius = z.coerce.number().int().min(1).max(250).safeParse(value(form,"radius"));
  const sort = z.enum(sorts).safeParse(value(form,"sort"));
  const options = { path:"/", maxAge:31536000, sameSite:"lax" as const, httpOnly:true };
  if (location.success) jar.set("bookden-area",location.data,options);
  if (radius.success) jar.set("bookden-radius",String(radius.data),options);
  if (sort.success) jar.set("bookden-sort",sort.data,options);
  const { db, user } = await session();
  if (db && user) await db.from("user_settings").update({
    ...(location.success && {location_id:location.data}), ...(radius.success && {radius_km:radius.data}),
    ...(sort.success && {discovery_sort:sort.data}),
  }).eq("user_id",user.id);
  const next = new URL(safePath(value(form,"next")), "http://local");
  if (sort.success) next.searchParams.set("sort",sort.data);
  if (location.success) next.searchParams.delete("location");
  redirect(next.pathname+next.search);
}

function isOwnPhoto(path: string, userId: string) {
  return path.startsWith(userId+"/") && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(path);
}

export async function saveProfile(_prev: Feedback, form: FormData): Promise<Feedback> {
  const {db,user} = await account("/onboarding");
  const parsed = z.object({username:z.string().regex(/^[a-z0-9_]{3,24}$/),display_name:z.string().min(1).max(80),bio:z.string().max(500),location:area,interests:z.string().max(500)}).safeParse({
    username:value(form,"username").toLowerCase(),display_name:value(form,"display_name"),bio:value(form,"bio"),location:value(form,"area"),interests:value(form,"interests")
  });
  if (!parsed.success) return {error:"Enter a display name, a valid username, and confirm your neighborhood."};
  const x = parsed.data;
  const imagePath = value(form,"uploaded_avatar");
  if (imagePath) {
    if (!isOwnPhoto(imagePath,user.id)) return {error:"Invalid profile photo."};
    const {data,error}=await db.storage.from("avatars").info(imagePath);
    if (error||!data) return {error:"Profile photo unavailable."};
  }
  const update = await db.from("profiles").update({
    username:x.username,display_name:x.display_name,bio:x.bio,location_id:form.has("public_location")?x.location:null,
    wishlist_public:form.has("public_wishlist"),...(imagePath && {avatar_url:publicImage("avatars",imagePath)}),
  }).eq("id",user.id);
  if (update.error) {
    if (imagePath) await db.storage.from("avatars").remove([imagePath]);
    return feedback(update.error);
  }
  const settings = await db.from("user_settings").update({
    location_id:x.location,genres:split(value(form,"genres")),languages:split(value(form,"languages")),interests:x.interests,
    ...(form.has("preferences") && { email_categories:form.getAll("email").filter(x=>["request","transaction","message","social","wishlist"].includes(String(x))),nearby_wishlist:form.has("nearby_wishlist") }),
  }).eq("user_id",user.id);
  if (settings.error) return feedback(settings.error);
  revalidatePath("/", "layout");
  redirect("/account");
}

function catalogWriteError(error: {code?: string; message: string}, source: string) {
  const code = error.code ?? "unknown";
  console.warn("Catalog write failed", {source, code});
  if (code === "PGRST205" || code === "42P01") {
    return new Error("Bookleu could not find the catalog table in Supabase. Check the connected project and database migrations.");
  }
  if (source === "isbndb" && error.code === "23514" && error.message.includes("books_external_source_check")) {
    return new Error("This database needs the catalog-cover migration before it can save ISBNdb editions. Apply migration 008 or enter the book manually with a photo.");
  }
  if (["42501","PGRST301","PGRST302","PGRST303"].includes(code) || error.message === "Invalid API key") {
    return new Error("Bookleu could not write to the catalog. Check the server’s Supabase service-role key, or enter the book manually.");
  }
  return new Error("The catalog could not save this edition. Try again or choose Enter manually.");
}

async function catalogId(db: Awaited<ReturnType<typeof reader>>["db"], userId: string, f: FormData) {
  const id = uuid.safeParse(value(f,"book_id"));
  if (id.success) return id.data;
  const isbndb = value(f,"isbndb_id");
  const external = isbndb || value(f,"external_id");
  if (external) {
    const source = isbndb ? "isbndb" : "open_library";
    if (isbndb ? !/^(?:\d{9}[\dX]|\d{13})$/.test(external) : !/^OL\d{1,15}M$/.test(external)) {
      throw new Error("Choose a valid edition or enter it manually.");
    }
    const admin = adminDatabase();
    if (!admin) throw new Error("Catalog import requires a server-side Supabase key. Manual entry is available.");
    const found = await admin.from("books").select("id").eq("external_source",source).eq("external_id",external).maybeSingle();
    if (found.error) throw catalogWriteError(found.error,source);
    if (found.data) return found.data.id as string;
    const metadata = isbndb ? await fetchIsbnDbEdition(external) : await fetchEdition(external);
    if (!metadata) throw new Error("The catalog could not verify this edition. Try again or enter it manually.");
    const inserted = await admin.from("books").upsert(metadata,{onConflict:"external_source,external_id",ignoreDuplicates:true}).select("id").maybeSingle();
    if (inserted.error) throw catalogWriteError(inserted.error,source);
    if (inserted.data) return inserted.data.id as string;

    // If another listing imported this edition concurrently, use its existing record.
    const saved = await admin.from("books").select("id").eq("external_source",source).eq("external_id",external).single();
    if (saved.error) throw catalogWriteError(saved.error,source);
    if (saved.data) return saved.data.id as string;
    throw new Error("The catalog could not retrieve this edition.");
  }
  const title=value(f,"title"), authors=split(value(f,"authors"));
  if (!title || title.length>250 || !authors.length) throw new Error("Enter a title and at least one author.");
  const isbn=value(f,"isbn").replace(/[ -]/g,"").toUpperCase();
  const year=value(f,"year");
  if ((isbn && !/^([0-9]{9}[0-9X]|[0-9]{13})$/.test(isbn)) || (year && !/^\d{1,4}$/.test(year))) throw new Error("Check the ISBN and publication year.");
  const result = await db.from("books").insert({title,authors,created_by:userId,isbn_10:isbn.length===10?isbn:null,isbn_13:isbn.length===13?isbn:null,
    language:value(f,"language").slice(0,60)||null,edition:value(f,"edition").slice(0,100)||null,publisher:value(f,"publisher").slice(0,120)||null,
    publication_year:year?Number(year):null,genres:split(value(f,"genres")),description:value(f,"book_description").slice(0,2000)||null}).select("id").single();
  if (!result.data) throw new Error("The catalog entry could not be saved.");
  return result.data.id as string;
}

export async function saveListing(_prev: Feedback, form: FormData): Promise<Feedback> {
  const {db,user} = await reader("/listings/new");
  const target = value(form,"target");
  if (target && !uuid.safeParse(target).success) return {error:"Invalid listing."};
  const condition = z.enum(conditions).safeParse(value(form,"condition"));
  const pickup = area.safeParse(value(form,"area"));
  const modes = z.array(z.enum(offers)).min(1).max(3).safeParse([...new Set(form.getAll("offers"))]);
  const priced = modes.success && modes.data.includes("sale");
  const asking = priced ? Number(value(form,"price")) : null;
  if (!condition.success || !pickup.success || !modes.success || (asking!==null && (!Number.isInteger(asking) || asking<1 || asking>1000000))) return {error:"Choose a condition, pickup area, offer type, and valid price for sales."};
  const uploaded=form.getAll("uploaded_images").map(String);
  const keep=target?form.getAll("keep_images").map(String):[];
  const photos=[...keep,...uploaded];
  if (photos.length>5 || photos.some(path=>!isOwnPhoto(path,user.id))) return {error:"Upload up to five valid photos of your copy."};
  let catalog: string | null;
  try { catalog=target?null:await catalogId(db,user.id,form); }
  catch(e) { return {error:(e as Error).message}; }
  const result=await db.rpc("save_listing",{target:target||null,catalog,physical_condition:condition.data,details:value(form,"description").slice(0,2000),modes:modes.data,asking,pickup:pickup.data,
    delivers:form.has("delivery"),preferences:value(form,"swap_preferences").slice(0,500),photos});
  if (result.error?.code === "P0001" && result.error.message === "Add one to five photos" && !photos.length) {
    return {error:"This database needs migration 008 to list a book using its catalog cover. Upload a photo or apply the migration."};
  }
  if (result.error) return feedback(result.error);
  revalidatePath("/");
  redirect("/books/"+result.data);
}

export async function archiveListing(_prev: Feedback, form: FormData): Promise<Feedback> {
  const {db} = await reader("/account");
  const target = uuid.safeParse(value(form,"target"));
  if (!target.success) return {error:"Invalid listing."};
  const result = await db.rpc("archive_listing",{target:target.data});
  if (result.error) return feedback(result.error);
  redirect("/account");
}

export async function applyAction(_prev: Feedback, form: FormData): Promise<Feedback> {
  const next = safePath(value(form,"next"),"/account");
  const {db,user} = await reader(next);
  const id = uuid.safeParse(value(form,"id"));
  if (!id.success) return {error:"This item is unavailable."};
  const target=id.data, action=value(form,"action");
  let result: {error:{message:string;code?:string}|null;data?:unknown};
  switch (action) {
    case "request": {
      const kind=z.enum(offers).safeParse(value(form,"kind"));
      if (!kind.success) return {error:"Choose an available offer."};
      result=await db.rpc("create_request",{target,kind:kind.data});
      if (!result.error) redirect("/requests/"+result.data);
      break;
    }
    case "propose": case "accept": case "decline": case "cancel": case "confirm": case "dispute": {
      const offered=uuid.safeParse(value(form,"offered"));
      if (action==="propose"&&!offered.success) return {error:"Choose a swap listing."};
      const reason=value(form,"reason");
      if (action==="dispute"&&!reason) return {error:"Describe the issue."};
      result=await db.rpc("advance_request",{target,operation:action,offered:offered.success?offered.data:null,reason:reason.slice(0,1000)||null});
      break;
    }
    case "wishlist": result=await db.from("wishlists").upsert({user_id:user.id,book_id:target},{ignoreDuplicates:true}); break;
    case "unwishlist": result=await db.from("wishlists").delete().eq("user_id",user.id).eq("book_id",target); break;
    case "shelf": {
      const status=z.enum(["owned","reading","finished","want_to_read"]).safeParse(value(form,"reading_status"));
      if (!status.success) return {error:"Choose a reading status."};
      result=await db.from("bookshelf_entries").upsert({user_id:user.id,book_id:target,reading_status:status.data,is_public:form.has("is_public")});
      break;
    }
    case "unshelf": result=await db.from("bookshelf_entries").delete().eq("user_id",user.id).eq("book_id",target); break;
    case "follow": result=await db.from("follows").upsert({follower_id:user.id,followed_id:target},{ignoreDuplicates:true}); break;
    case "unfollow": result=await db.from("follows").delete().eq("follower_id",user.id).eq("followed_id",target); break;
    case "block": result=await db.from("blocks").upsert({blocker_id:user.id,blocked_id:target},{ignoreDuplicates:true}); break;
    case "unblock": result=await db.from("blocks").delete().eq("blocker_id",user.id).eq("blocked_id",target); break;
    case "notice": result=await db.rpc("mark_notification",{target}); break;
    case "notice_all": result=await db.rpc("mark_notification",{target:null}); break;
    case "report": {
      const reason=value(form,"reason");
      if (!reason) return {error:"Describe what happened."};
      const transaction=uuid.safeParse(value(form,"transaction"));
      result=await db.from("reports").insert({reporter_id:user.id,reported_user_id:target,transaction_id:transaction.success?transaction.data:null,reason:reason.slice(0,1000)}); break;
    }
    case "release_dispute": result=await db.rpc("release_disputed_exchange",{target}); break;
    case "moderate": result=await db.from("reports").update({status:"closed"}).eq("id",target); break;
    case "book_review": case "transaction_review": {
      const rating=z.coerce.number().int().min(1).max(5).safeParse(value(form,"rating"));
      if (!rating.success) return {error:"Choose a rating."};
      const body=value(form,"review").slice(0,500);
      result=action==="book_review"?await db.from("book_reviews").upsert({reviewer_id:user.id,book_id:target,rating:rating.data,review:body}):
        await db.rpc("review_transaction",{target,stars:rating.data,text_body:body});
      break;
    }
    default: return {error:"Unknown action."};
  }
  revalidatePath(next.split("?")[0]);
  if (action.startsWith("notice")) revalidatePath("/", "layout");
  return feedback(result.error);
}

export async function addShelfBook(_prev: Feedback, form: FormData): Promise<Feedback> {
  const {db,user} = await reader("/shelf");
  try {
    const book = await catalogId(db,user.id,form);
    if (value(form,"destination")==="wishlist") {
      const {error}=await db.from("wishlists").upsert({user_id:user.id,book_id:book},{ignoreDuplicates:true});
      if (error) return feedback(error);
    } else {
      const {error}=await db.from("bookshelf_entries").upsert({user_id:user.id,book_id:book,reading_status:"owned",is_public:false});
      if (error) return feedback(error);
    }
  } catch(e) { return {error:(e as Error).message}; }
  revalidatePath("/shelf");
  return {success:"Book added."};
}

export async function deleteAccount(_prev: Feedback, form: FormData): Promise<Feedback> {
  const {db}=await account("/account/settings");
  if (value(form,"confirm")!=="DELETE") return {error:"Type DELETE to confirm."};
  const {error}=await db.rpc("close_account");
  if (error) return feedback(error);
  await db.auth.signOut({scope:"local"});
  redirect("/");
}
