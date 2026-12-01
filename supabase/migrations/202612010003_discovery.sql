set search_path=public,extensions;
create function discover_books(
 area text default null, radius integer default 15, ordering text default 'nearest', term text default '',
 mode offer_kind default null, category text default '', book_language text default '', quality book_condition default null,
 minimum integer default null, maximum integer default null, author text default '', follow_only boolean default false,
 page_offset integer default 0, availability listing_status default 'active', saved_only boolean default false
) returns table(
 id uuid,book_id uuid,title text,authors text[],cover_url text,photo text,price integer,offers offer_kind[],
 condition book_condition,pickup_label text,distance_km numeric,created_at timestamptz,owner_id uuid,saved boolean
) language sql stable security definer set search_path=public,extensions,pg_temp as $$
 with origin as (select center from neighborhoods where neighborhoods.id=area),
 nearby as (
  select n.id,n.label,(select st_distance(n.center,origin.center)/1000 from origin) km
  from neighborhoods n
  where not exists(select 1 from origin) or st_dwithin(n.center,(select center from origin),least(greatest(radius,1),250)*1000)
 ), candidates as (
 select l.id,l.book_id,b.title,b.authors,b.cover_url,
 (select i.storage_path from listing_images i where i.listing_id=l.id order by i.sort_order limit 1) photo,
 l.price,l.offers,l.condition,n.label,round(n.km::numeric,1) km,l.created_at,l.owner_id,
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
 and (not follow_only or exists(select 1 from follows f where f.follower_id=auth.uid() and f.followed_id=l.owner_id))
 and (not saved_only or exists(select 1 from wishlists w where w.user_id=auth.uid() and w.book_id=l.book_id))
 and not exists(select 1 from blocks z where (z.blocker_id,z.blocked_id) in ((auth.uid(),l.owner_id),(l.owner_id,auth.uid())))
 )
 select c.id,c.book_id,c.title,c.authors,c.cover_url,c.photo,c.price,c.offers,c.condition,c.label,c.km,c.created_at,c.owner_id,c.saved
 from candidates c
 order by case when ordering='nearest' then c.km end nulls last,c.score desc,c.created_at desc,c.id
 limit 24 offset least(greatest(page_offset,0),2400)
$$;
revoke execute on function discover_books(text,integer,text,text,offer_kind,text,text,book_condition,integer,integer,text,boolean,integer,listing_status,boolean) from public, anon, authenticated;
grant execute on function discover_books(text,integer,text,text,offer_kind,text,text,book_condition,integer,integer,text,boolean,integer,listing_status,boolean) to anon,authenticated;

create function local_book_search(term text)
returns setof books language sql stable set search_path=public,extensions,pg_temp as $$
 select b.* from books b where char_length(term) between 2 and 120 and
 (b.title ilike '%'||term||'%' or array_to_string(b.authors,' ') ilike '%'||term||'%'
 or b.isbn_10=replace(term,'-','') or b.isbn_13=replace(term,'-','') or word_similarity(term,b.title)>0.43)
 order by greatest(word_similarity(term,b.title), word_similarity(term,array_to_string(b.authors,' '))) desc
 limit 8
$$;

create function profile_exchange_count(reader uuid) returns bigint language sql stable security definer set search_path=public,pg_temp as $$
 select count(*) from requests where status='completed' and reader in (owner_id,requester_id)
$$;

create function close_account() returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Sign in required'; end if;
 if exists(select 1 from requests where actor in (owner_id,requester_id) and status in ('accepted','disputed'))
 then raise exception 'Resolve active exchanges before deleting your account'; end if;
 update requests set status='cancelled',updated_at=now() where actor in (owner_id,requester_id) and status in ('pending','proposed');
 update book_listings set status='archived',description='',swap_preferences='' where owner_id=actor;
 delete from bookshelf_entries where user_id=actor;
 delete from wishlists where user_id=actor;
 delete from follows where actor in (follower_id,followed_id);
 delete from blocks where actor in (blocker_id,blocked_id);
 delete from notifications where user_id=actor;
 delete from user_settings where user_id=actor;
 delete from book_reviews where reviewer_id=actor;
 update profiles set username=null,display_name='Deleted reader',avatar_url=null,bio='',location_id=null,wishlist_public=false where id=actor;
 update auth.users set email=null,phone=null,raw_user_meta_data='{}',raw_app_meta_data='{}',banned_until='infinity',deleted_at=now() where id=actor;
 delete from auth.sessions where user_id=actor;
 delete from auth.identities where user_id=actor;
end $$;
revoke execute on function close_account() from public, anon, authenticated;
grant execute on function close_account() to authenticated;
