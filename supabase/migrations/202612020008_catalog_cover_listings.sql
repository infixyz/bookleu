set search_path=public,extensions;

alter table books drop constraint books_external_source_check;
alter table books add constraint books_external_source_check check (external_source in ('manual','open_library','isbndb'));

create or replace function save_listing(target uuid, catalog uuid, physical_condition book_condition, details text, modes offer_kind[],
 asking integer, pickup text, delivers boolean, preferences text, photos text[])
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); result_id uuid; listing_book_id uuid; path text;
begin
 photos := coalesce(photos, array[]::text[]);
 if cardinality(photos)>5 then raise exception 'Upload up to five photos'; end if;
 foreach path in array photos loop
  if path is null or split_part(path,'/',1)<>actor::text
    or not exists(select 1 from storage.objects where bucket_id='book-photos' and name=path)
  then raise exception 'Invalid photo'; end if;
 end loop;
 if target is null then
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 7));
  if (select count(*) from book_listings where owner_id=actor and created_at>now()-interval '1 hour')>=15 then raise exception 'Listing limit reached'; end if;
  insert into book_listings(book_id,owner_id,condition,description,offers,price,pickup_id,delivery,swap_preferences)
  values(catalog,actor,physical_condition,details,modes,asking,pickup,delivers,preferences)
  returning id,book_id into result_id,listing_book_id;
 else
  update book_listings set condition=physical_condition, description=details, offers=modes, price=asking,pickup_id=pickup,
   delivery=delivers,swap_preferences=preferences,updated_at=now()
  where id=target and owner_id=actor and status='active' returning id,book_id into result_id,listing_book_id;
  if result_id is null then raise exception 'Listing is unavailable for editing'; end if;
  delete from listing_images i where i.listing_id=target;
 end if;
 if cardinality(photos)=0 and not exists(
  select 1 from books b where b.id=listing_book_id and b.cover_url ~ '^https://(covers\.openlibrary\.org|images\.isbndb\.com)/[^[:space:]]+$'
 ) then raise exception 'Add a photo of your copy when there is no catalog cover'; end if;
 insert into listing_images(listing_id,storage_path,sort_order)
 select result_id,photo,ordinality-1 from unnest(photos) with ordinality as p(photo,ordinality);
 return result_id;
end $$;
