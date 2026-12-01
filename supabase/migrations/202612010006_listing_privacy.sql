set search_path=public,extensions;
revoke select on book_listings,listing_images,requests,transaction_events,books from anon,authenticated;
grant select(id,book_id,condition,description,offers,price,pickup_id,delivery,swap_preferences,status,created_at,updated_at) on book_listings to anon,authenticated;
grant select(id,listing_id,sort_order) on listing_images to anon,authenticated;
grant select(id,listing_id,request_type,status,asking_price,created_at,updated_at) on requests to authenticated;
grant select(id,request_id,transaction_id,event_type,created_at) on transaction_events to authenticated;
grant select(id,title,authors,isbn_10,isbn_13,edition,language,publication_year,publisher,genres,description,cover_url,external_source,external_id,created_at) on books to anon,authenticated;

create function own_listings(target uuid default null)
returns table(id uuid) language sql stable security definer set search_path=public,pg_temp as $$
 select l.id from book_listings l where owner_id=auth.uid() and (target is null or l.id=target)
 order by created_at desc limit 100
$$;

create function own_listing_photos(target uuid)
returns table(id uuid,storage_path text,sort_order integer) language sql stable security definer set search_path=public,pg_temp as $$
 select i.id,i.storage_path,i.sort_order from listing_images i join book_listings l on l.id=i.listing_id
 where l.id=target and l.owner_id=auth.uid()
$$;

create function request_access(target uuid default null, incoming_only boolean default null)
returns table(id uuid,incoming boolean,counterpart uuid) language sql stable security definer set search_path=public,pg_temp as $$
 select r.id,r.owner_id=auth.uid(),
 case when exists(select 1 from transactions t where t.request_id=r.id)
 then case when r.owner_id=auth.uid() then r.requester_id else r.owner_id end end
 from requests r where auth.uid() in (r.owner_id,r.requester_id)
 and (target is null or r.id=target)
 and (incoming_only is null or (r.owner_id=auth.uid())=incoming_only)
 order by r.created_at desc limit 100
$$;

create function request_swap_options(target uuid)
returns table(id uuid,title text) language sql stable security definer set search_path=public,pg_temp as $$
 select l.id,b.title from requests r join book_listings l on l.owner_id=r.requester_id join books b on b.id=l.book_id
 where r.id=target and r.owner_id=auth.uid() and r.status='pending' and r.request_type='swap'
 and l.status='active' and 'swap'=any(l.offers)
 order by l.created_at desc limit 100
$$;

revoke execute on function own_listings(uuid),own_listing_photos(uuid),request_access(uuid,boolean),request_swap_options(uuid) from public,anon,authenticated;
grant execute on function own_listings(uuid),own_listing_photos(uuid),request_access(uuid,boolean),request_swap_options(uuid) to authenticated;

drop function discover_books(text,integer,text,text,offer_kind,text,text,book_condition,integer,integer,text,boolean,integer,listing_status,boolean);
drop function local_book_search(text);
create function discover_books(
 area text default null, radius integer default 15, ordering text default 'nearest', term text default '',
 mode offer_kind default null, category text default '', book_language text default '', quality book_condition default null,
 minimum integer default null, maximum integer default null, author text default '',
 page_offset integer default 0, availability listing_status default 'active', saved_only boolean default false
) returns table(
 id uuid,book_id uuid,title text,authors text[],cover_url text,photo text,price integer,offers offer_kind[],
 condition book_condition,pickup_label text,distance_km numeric,created_at timestamptz,saved boolean,pickup_id text
) language sql stable security definer set search_path=public,extensions,pg_temp as $$
 with origin as (select center from neighborhoods where neighborhoods.id=area),
 nearby as (
  select n.id,n.label,(select st_distance(n.center,origin.center)/1000 from origin) km
  from neighborhoods n
  where not exists(select 1 from origin) or st_dwithin(n.center,(select center from origin),least(greatest(radius,1),250)*1000)
 ), candidates as (
 select l.id,l.book_id,b.title,b.authors,b.cover_url,
 (select i.id::text from listing_images i where i.listing_id=l.id order by i.sort_order limit 1) photo,
 l.price,l.offers,l.condition,n.label,round(n.km::numeric,1) km,l.created_at,l.pickup_id,
 exists(select 1 from wishlists w where w.user_id=auth.uid() and w.book_id=b.id) saved,
 case when ordering='personal' then
   (case when b.genres && s.genres then 5 else 0 end) +
   (case when b.language=any(s.languages) then 3 else 0 end) +
   (case when exists(select 1 from wishlists w where w.user_id=auth.uid() and w.book_id=b.id) then 8 else 0 end) +
   (case when exists(select 1 from bookshelf_entries e join books owned on owned.id=e.book_id
     where e.user_id=auth.uid() and (owned.genres && b.genres or owned.authors && b.authors)) then 3 else 0 end)
   - coalesce(n.km,0)/5
 when ordering='trending' then
   (select count(*) from listing_views v where v.listing_id=l.id and v.viewed_at>now()-interval '7 days') +
   3*(select count(*) from wishlist_activity w where w.listing_id=l.id and w.saved_at>now()-interval '7 days') +
   5*(select count(distinct requester_id) from requests r where r.listing_id=l.id and r.created_at>now()-interval '7 days')
 else 0 end score
 from book_listings l join books b on b.id=l.book_id join nearby n on n.id=l.pickup_id
 left join user_settings s on s.user_id=auth.uid()
 where l.status=availability and availability in ('active','sold','swapped','given_away')
 and (mode is null or mode=any(l.offers)) and (quality is null or l.condition=quality)
 and (minimum is null or l.price>=minimum) and (maximum is null or l.price<=maximum)
 and (category='' or exists(select 1 from unnest(b.genres) g where lower(g)=lower(category)))
 and (book_language='' or lower(b.language)=lower(book_language))
 and (author='' or array_to_string(b.authors,' ') ilike '%'||left(author,100)||'%')
 and (term='' or b.title ilike '%'||left(term,120)||'%' or array_to_string(b.authors,' ') ilike '%'||left(term,120)||'%'
   or b.isbn_10=regexp_replace(term,'[^0-9X]','','g') or b.isbn_13=regexp_replace(term,'[^0-9]','','g')
   or word_similarity(left(term,120),b.title)>0.46)
 and (not saved_only or exists(select 1 from wishlists w where w.user_id=auth.uid() and w.book_id=l.book_id))
 and not exists(select 1 from blocks z where (z.blocker_id,z.blocked_id) in ((auth.uid(),l.owner_id),(l.owner_id,auth.uid())))
 )
 select c.id,c.book_id,c.title,c.authors,c.cover_url,c.photo,c.price,c.offers,c.condition,c.label,c.km,c.created_at,c.saved,c.pickup_id
 from candidates c
 order by case when ordering='nearest' then c.km end nulls last,c.score desc,c.created_at desc,c.id
 limit 24 offset least(greatest(page_offset,0),2400)
$$;
revoke execute on function discover_books(text,integer,text,text,offer_kind,text,text,book_condition,integer,integer,text,integer,listing_status,boolean) from public, anon, authenticated;
grant execute on function discover_books(text,integer,text,text,offer_kind,text,text,book_condition,integer,integer,text,integer,listing_status,boolean) to anon,authenticated;


create function local_book_search(term text)
returns table(id uuid,title text,authors text[],cover_url text,external_id text,edition text,publication_year integer,isbn_13 text)
language sql stable set search_path=public,extensions,pg_temp as $$
 select b.id,b.title,b.authors,b.cover_url,b.external_id,b.edition,b.publication_year,b.isbn_13
 from books b where char_length(term) between 2 and 120 and
 (b.title ilike '%'||term||'%' or array_to_string(b.authors,' ') ilike '%'||term||'%'
 or b.isbn_10=replace(term,'-','') or b.isbn_13=replace(term,'-','') or word_similarity(term,b.title)>0.43)
 order by greatest(word_similarity(term,b.title), word_similarity(term,array_to_string(b.authors,' '))) desc
 limit 8
$$;

update storage.buckets set public=false where id='book-photos';

create function can_report_transaction(target uuid, reader uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from transactions t join requests r on r.id=t.request_id
 where t.id=target and ((r.owner_id=auth.uid() and r.requester_id=reader) or (r.requester_id=auth.uid() and r.owner_id=reader)))
$$;
revoke execute on function can_report_transaction(uuid,uuid) from public,anon,authenticated;
grant execute on function can_report_transaction(uuid,uuid) to authenticated;
drop policy reports_create on reports;
create policy reports_create on reports for insert with check (
 reporter_id=auth.uid() and (transaction_id is null or can_report_transaction(transaction_id,reported_user_id))
);
