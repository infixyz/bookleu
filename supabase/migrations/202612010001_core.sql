create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
set search_path = public, extensions;

create type public.listing_status as enum ('active','reserved','sold','swapped','given_away','archived');
create type public.offer_kind as enum ('sale','swap','giveaway');
create type public.request_status as enum ('pending','proposed','accepted','completed','declined','cancelled','disputed');
create type public.reading_status as enum ('owned','reading','finished','want_to_read');
create type public.book_condition as enum ('like_new','good','fair','poor');

create table neighborhoods (
  id text primary key, label text not null, center geography(point,4326) not null
);
create index neighborhood_location_idx on neighborhoods using gist(center);
insert into neighborhoods values
 ('thamel','Thamel, Kathmandu',st_point(85.312,27.715,4326)::geography),
 ('lazimpat','Lazimpat, Kathmandu',st_point(85.322,27.723,4326)::geography),
 ('baluwatar','Baluwatar, Kathmandu',st_point(85.334,27.729,4326)::geography),
 ('baneshwor','New Baneshwor, Kathmandu',st_point(85.343,27.689,4326)::geography),
 ('boudha','Boudha, Kathmandu',st_point(85.361,27.722,4326)::geography),
 ('kalanki','Kalanki, Kathmandu',st_point(85.282,27.693,4326)::geography),
 ('patan','Patan, Lalitpur',st_point(85.325,27.673,4326)::geography),
 ('jhamsikhel','Jhamsikhel, Lalitpur',st_point(85.310,27.680,4326)::geography),
 ('bhaktapur','Bhaktapur',st_point(85.428,27.672,4326)::geography),
 ('kirtipur','Kirtipur',st_point(85.277,27.678,4326)::geography),
 ('pokhara','Lakeside, Pokhara',st_point(83.958,28.212,4326)::geography),
 ('bharatpur','Bharatpur, Chitwan',st_point(84.433,27.685,4326)::geography),
 ('butwal','Butwal',st_point(83.466,27.700,4326)::geography),
 ('dharan','Dharan',st_point(87.280,26.813,4326)::geography),
 ('biratnagar','Biratnagar',st_point(87.272,26.453,4326)::geography);

create table profiles (
 id uuid primary key references auth.users on delete cascade,
 username text unique check (username ~ '^[a-z0-9_]{3,24}$'),
 display_name text not null check (char_length(display_name) between 1 and 80),
 avatar_url text, bio text not null default '' check (char_length(bio)<=500),
 location_id text references neighborhoods, wishlist_public boolean not null default false,
 created_at timestamptz not null default now()
);
create table user_settings (
 user_id uuid primary key references profiles on delete cascade,
 location_id text references neighborhoods, discovery_sort text not null default 'nearest' check(discovery_sort in ('nearest','recent','personal','trending')),
 radius_km integer not null default 15 check(radius_km between 1 and 250),
 genres text[] not null default '{}', languages text[] not null default '{}',
 interests text not null default '' check(char_length(interests)<=500),
 email_categories text[] not null default array['request','transaction','message'],
 nearby_wishlist boolean not null default true
);
create function public.initialize_profile() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into profiles(id,display_name,avatar_url) values(new.id,coalesce(nullif(left(new.raw_user_meta_data->>'full_name',80),''),'Reader'),case when new.raw_user_meta_data->>'avatar_url' like 'https://lh3.googleusercontent.com/%' then new.raw_user_meta_data->>'avatar_url' end);
 insert into user_settings(user_id) values(new.id);
 return new;
end $$;
create trigger initialize_profile after insert on auth.users for each row execute function public.initialize_profile();

create table books (
 id uuid primary key default gen_random_uuid(), title text not null check(char_length(title) between 1 and 250),
 authors text[] not null check(cardinality(authors) between 1 and 15), isbn_10 text check(isbn_10 ~ '^[0-9]{9}[0-9X]$'),
 isbn_13 text check(isbn_13 ~ '^[0-9]{13}$'), edition text, language text, publication_year integer check(publication_year between 1 and 2200),
 publisher text, genres text[] not null default '{}', description text, cover_url text,
 external_source text not null default 'manual' check(external_source in ('manual','open_library')),
 external_id text, created_by uuid references profiles on delete set null, created_at timestamptz not null default now(),
 unique(external_source,external_id), check((external_source='manual') = (external_id is null))
);
create index book_title_search_idx on books using gin(title gin_trgm_ops);
create index books_isbn10_idx on books(isbn_10);
create index books_isbn13_idx on books(isbn_13);
create table book_listings (
 id uuid primary key default gen_random_uuid(), book_id uuid not null references books,
 owner_id uuid not null default auth.uid() references profiles on delete restrict,
 condition book_condition not null, description text not null default '' check(char_length(description)<=2000),
 offers offer_kind[] not null check(cardinality(offers) between 1 and 3),
 price integer check(price between 1 and 1000000), pickup_id text not null references neighborhoods,
 delivery boolean not null default false, swap_preferences text not null default '' check(char_length(swap_preferences)<=500),
 status listing_status not null default 'active', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(('sale'=any(offers))=(price is not null))
);
create index listing_pickup_idx on book_listings(pickup_id) where status='active';
create index listing_book_idx on book_listings(book_id);
create index listing_owner_idx on book_listings(owner_id, status);
create table listing_images (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null references book_listings on delete cascade,
 storage_path text not null unique, sort_order integer not null check(sort_order between 0 and 4), unique(listing_id,sort_order)
);
create table bookshelf_entries (
 user_id uuid not null default auth.uid() references profiles on delete cascade, book_id uuid not null references books,
 reading_status reading_status not null, is_public boolean not null default false, created_at timestamptz not null default now(), primary key(user_id,book_id)
);
create table wishlists (
 user_id uuid not null default auth.uid() references profiles on delete cascade, book_id uuid not null references books,
 created_at timestamptz not null default now(), primary key(user_id,book_id)
);
create index wishlist_book_idx on wishlists(book_id);
create table follows (
 follower_id uuid not null default auth.uid() references profiles on delete cascade, followed_id uuid not null references profiles on delete cascade,
 created_at timestamptz not null default now(), primary key(follower_id,followed_id), check(follower_id<>followed_id)
);
create index follows_followed_idx on follows(followed_id);
create table blocks (
 blocker_id uuid not null default auth.uid() references profiles on delete cascade, blocked_id uuid not null references profiles on delete cascade,
 created_at timestamptz not null default now(), primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
create table requests (
 id uuid primary key default gen_random_uuid(), requester_id uuid not null references profiles on delete restrict,
 owner_id uuid not null references profiles on delete restrict, listing_id uuid not null references book_listings,
 request_type offer_kind not null, status request_status not null default 'pending',
 asking_price integer, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(requester_id<>owner_id)
);
create unique index one_active_request on requests(requester_id,listing_id) where status in ('pending','proposed','accepted','disputed');
create index requests_owner_idx on requests(owner_id,created_at desc);
create index requests_listing_idx on requests(listing_id);
create table swap_proposals (
 request_id uuid primary key references requests, offered_listing_id uuid not null references book_listings, created_at timestamptz not null default now()
);
create table transactions (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique references requests,
 transaction_type offer_kind not null, status request_status not null default 'accepted' check(status in ('accepted','completed','cancelled','disputed')),
 accepted_at timestamptz not null default now(), completed_at timestamptz,
 owner_confirmed_at timestamptz, requester_confirmed_at timestamptz
);
create table transaction_events (
 id bigint generated always as identity primary key, request_id uuid not null references requests,
 transaction_id uuid references transactions, actor_id uuid references profiles on delete set null,
 event_type text not null, created_at timestamptz not null default now()
);
create table conversations (
 id uuid primary key default gen_random_uuid(), transaction_id uuid not null unique references transactions, created_at timestamptz not null default now()
);
create table messages (
 id uuid primary key default gen_random_uuid(), conversation_id uuid not null references conversations,
 sender_id uuid not null references profiles on delete restrict, body text not null check(char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now(), read_at timestamptz
);
create index conversation_message_idx on messages(conversation_id,created_at);
create table notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
 type text not null, title text not null, body text not null, href text not null, event_key text not null,
 related_entity_id uuid, read_at timestamptz, created_at timestamptz not null default now(), unique(user_id,event_key)
);
create index notifications_user_idx on notifications(user_id,created_at desc);
create table email_outbox (
 notification_id uuid primary key references notifications on delete cascade, attempts integer not null default 0,
 next_attempt_at timestamptz not null default now(), sent_at timestamptz
);
create table book_reviews (
 book_id uuid not null references books, reviewer_id uuid not null default auth.uid() references profiles on delete cascade,
 rating smallint not null check(rating between 1 and 5), review text not null check(char_length(review)<=500),
 created_at timestamptz not null default now(), primary key(book_id,reviewer_id)
);
create table transaction_reviews (
 transaction_id uuid not null references transactions, reviewer_id uuid not null references profiles on delete restrict,
 reviewed_user_id uuid not null references profiles on delete restrict, rating smallint not null check(rating between 1 and 5),
 review text not null check(char_length(review)<=500), created_at timestamptz not null default now(), primary key(transaction_id,reviewer_id)
);
create table reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid not null default auth.uid() references profiles on delete restrict,
 reported_user_id uuid not null references profiles on delete restrict, transaction_id uuid references transactions,
 reason text not null check(char_length(btrim(reason)) between 1 and 1000), status text not null default 'open' check(status in ('open','closed')),
 created_at timestamptz not null default now(), check(reporter_id<>reported_user_id)
);
create table listing_views (
 listing_id uuid not null references book_listings on delete cascade, viewer_id uuid not null references profiles on delete cascade,
 viewed_at timestamptz not null default now(), primary key(listing_id,viewer_id)
);
create table wishlist_activity (
 listing_id uuid not null references book_listings on delete cascade, user_id uuid not null references profiles on delete cascade,
 saved_at timestamptz not null default now(), primary key(listing_id,user_id)
);

do $$ declare item text;
begin
 foreach item in array array['neighborhoods','profiles','user_settings','books','book_listings','listing_images','bookshelf_entries','wishlists','follows','blocks','requests','swap_proposals','transactions','transaction_events','conversations','messages','notifications','email_outbox','book_reviews','transaction_reviews','reports','listing_views','wishlist_activity']
 loop execute format('alter table public.%I enable row level security',item);
 execute format('revoke all on public.%I from anon, authenticated',item);
 execute format('grant all on public.%I to service_role',item);
 end loop;
end $$;

create function public.is_admin() returns boolean language sql stable set search_path=public,pg_temp as $$
 select coalesce(auth.jwt()->'app_metadata'->>'role'='admin',false)
$$;
create function public.request_participant(target uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from requests where id=target and auth.uid() in (requester_id,owner_id))
$$;
create function public.conversation_participant(target uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from conversations c join transactions t on t.id=c.transaction_id join requests r on r.id=t.request_id where c.id=target and auth.uid() in (r.requester_id,r.owner_id))
$$;
revoke execute on function initialize_profile(), request_participant(uuid), conversation_participant(uuid) from public, anon, authenticated;
grant execute on function request_participant(uuid), conversation_participant(uuid) to authenticated;

grant select on neighborhoods,profiles,books,book_listings,listing_images,bookshelf_entries,wishlists,follows,book_reviews,transaction_reviews to anon,authenticated;
grant select on user_settings,blocks,requests,swap_proposals,transactions,transaction_events,conversations,messages,notifications,reports to authenticated;
grant update(display_name,username,avatar_url,bio,location_id,wishlist_public) on profiles to authenticated;
grant update(location_id,discovery_sort,radius_km,genres,languages,interests,email_categories,nearby_wishlist) on user_settings to authenticated;
grant insert(title,authors,isbn_10,isbn_13,edition,language,publisher,publication_year,genres,description,created_by) on books to authenticated;
grant insert, update(reading_status,is_public), delete on bookshelf_entries to authenticated;
grant insert, delete on wishlists,follows,blocks to authenticated;
grant insert, update(rating,review), delete on book_reviews to authenticated;
grant insert(reporter_id,reported_user_id,transaction_id,reason), update(status) on reports to authenticated;

create policy neighborhoods_read on neighborhoods for select using (true);
create policy profiles_read on profiles for select using (username is not null or id=auth.uid());
create policy profiles_update on profiles for update using (id=auth.uid()) with check (id=auth.uid());
create policy settings_self on user_settings for all using (user_id=auth.uid()) with check(user_id=auth.uid());
create policy books_read on books for select using (true);
create policy manual_books on books for insert with check (created_by=auth.uid() and external_source='manual' and cover_url is null);
create policy listings_read on book_listings for select using (status not in ('archived','reserved') or owner_id=auth.uid());
create policy images_read on listing_images for select using (exists(select 1 from book_listings l where l.id=listing_id));
create policy shelf_read on bookshelf_entries for select using (is_public or user_id=auth.uid());
create policy shelf_write on bookshelf_entries for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy wishlist_read on wishlists for select using(user_id=auth.uid() or exists(select 1 from profiles p where p.id=user_id and p.wishlist_public));
create policy wishlist_insert on wishlists for insert with check(user_id=auth.uid());
create policy wishlist_delete on wishlists for delete using(user_id=auth.uid());
create policy following_read on follows for select using(true);
create policy following_write on follows for all using(follower_id=auth.uid()) with check(follower_id=auth.uid());
create policy blocks_self on blocks for all using(blocker_id=auth.uid()) with check(blocker_id=auth.uid());
create policy request_read on requests for select using(auth.uid() in (owner_id,requester_id));
create policy proposal_read on swap_proposals for select using(request_participant(request_id));
create policy transaction_read on transactions for select using(request_participant(request_id));
create policy events_read on transaction_events for select using(request_participant(request_id));
create policy conversations_read on conversations for select using(conversation_participant(id));
create policy messages_read on messages for select using(conversation_participant(conversation_id));
create policy notifications_read on notifications for select using(user_id=auth.uid());
create policy book_reviews_read on book_reviews for select using(true);
create policy book_reviews_write on book_reviews for all using(reviewer_id=auth.uid()) with check(reviewer_id=auth.uid());
create policy feedback_read on transaction_reviews for select using(true);
create policy reports_read on reports for select using(reporter_id=auth.uid() or is_admin());
create policy reports_create on reports for insert with check(reporter_id=auth.uid() and (transaction_id is null or exists(
 select 1 from transactions t join requests r on r.id=t.request_id where t.id=transaction_id and reported_user_id in (r.requester_id,r.owner_id))));
create policy reports_moderate on reports for update using(is_admin()) with check(is_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('book-photos','book-photos',true,5242880,array['image/jpeg','image/png','image/webp']),
 ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy user_images_insert on storage.objects for insert to authenticated with check (
 bucket_id in ('book-photos','avatars') and (storage.foldername(name))[1]=auth.uid()::text
 and name ~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp)$'
);
create policy user_images_delete on storage.objects for delete to authenticated using (
 bucket_id in ('book-photos','avatars') and (storage.foldername(name))[1]=auth.uid()::text
);
alter publication supabase_realtime add table public.messages;
