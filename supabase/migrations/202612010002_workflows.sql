set search_path=public,extensions;

create function emit_notice(recipient uuid, category text, heading text, content text, link text, key text, entity uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare notice_id uuid;
begin
 insert into notifications(user_id,type,title,body,href,event_key,related_entity_id)
 values(recipient,category,heading,content,link,key,entity) on conflict do nothing returning id into notice_id;
 if notice_id is not null and exists(select 1 from user_settings where user_id=recipient and category=any(email_categories)) then
  insert into email_outbox(notification_id) values(notice_id);
 end if;
end $$;

create function require_reader() returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from profiles where id=actor and username is not null)
 then raise exception 'Complete your profile first' using errcode='42501'; end if;
 return actor;
end $$;

create function save_listing(target uuid, catalog uuid, physical_condition book_condition, details text, modes offer_kind[],
 asking integer, pickup text, delivers boolean, preferences text, photos text[])
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); result_id uuid; path text;
begin
 if coalesce(cardinality(photos),0) not between 1 and 5 then raise exception 'Add one to five photos'; end if;
 foreach path in array photos loop
  if split_part(path,'/',1)<>actor::text or not exists(select 1 from storage.objects where bucket_id='book-photos' and name=path)
  then raise exception 'Invalid photo'; end if;
 end loop;
 if target is null then
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 7));
  if (select count(*) from book_listings where owner_id=actor and created_at>now()-interval '1 hour')>=15 then raise exception 'Listing limit reached'; end if;
  insert into book_listings(book_id,owner_id,condition,description,offers,price,pickup_id,delivery,swap_preferences)
  values(catalog,actor,physical_condition,details,modes,asking,pickup,delivers,preferences) returning id into result_id;
 else
  update book_listings set condition=physical_condition, description=details, offers=modes, price=asking,pickup_id=pickup,
   delivery=delivers,swap_preferences=preferences,updated_at=now()
  where id=target and owner_id=actor and status='active' returning id into result_id;
  if result_id is null then raise exception 'Listing is unavailable for editing'; end if;
  delete from listing_images i where i.listing_id=target;
 end if;
 insert into listing_images(listing_id,storage_path,sort_order)
 select result_id,photo,ordinality-1 from unnest(photos) with ordinality as p(photo,ordinality);
 return result_id;
end $$;

create function archive_listing(target uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update book_listings set status='archived',updated_at=now() where id=target and owner_id=require_reader() and status='active';
 if not found then raise exception 'Listing cannot be archived'; end if;
end $$;

create function create_request(target uuid, kind offer_kind) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); l book_listings; result uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(actor::text,12));
 select * into l from book_listings where id=target for update;
 if l.id is null or l.status<>'active' or not kind=any(l.offers) or actor=l.owner_id then raise exception 'This offer is unavailable'; end if;
 if exists(select 1 from blocks where (blocker_id,blocked_id) in ((actor,l.owner_id),(l.owner_id,actor))) then raise exception 'This offer is unavailable'; end if;
 if (select count(*) from requests where requester_id=actor and created_at>now()-interval '1 hour')>=12 then raise exception 'Request limit reached. Try again later'; end if;
 if kind='swap' and not exists(select 1 from book_listings where owner_id=actor and status='active' and 'swap'=any(offers))
 then raise exception 'Publish a swap listing before requesting a swap'; end if;
 insert into requests(requester_id,owner_id,listing_id,request_type,asking_price) values(actor,l.owner_id,target,kind,case when kind='sale' then l.price end) returning id into result;
 insert into transaction_events(request_id,actor_id,event_type) values(result,actor,'requested');
 perform emit_notice(l.owner_id,'request',case kind when 'sale' then 'New purchase request' when 'swap' then 'New swap request' else 'New giveaway request' end,
 'A reader is interested in your book.','/requests/'||result,result||':requested',result);
 return result;
end $$;

create function advance_request(target uuid, operation text, offered uuid default null, reason text default null)
returns request_status language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); r requests; t transactions; desired book_listings; other_book book_listings;
 proposed_id uuid; recipient uuid; next_status request_status; event text:=operation;
begin
 select * into r from requests where id=target for update;
 if r.id is null or actor not in (r.owner_id,r.requester_id) then raise exception 'Request unavailable' using errcode='42501'; end if;
 recipient:=case when actor=r.owner_id then r.requester_id else r.owner_id end;
 select offered_listing_id into proposed_id from swap_proposals where request_id=r.id;
 select * into t from transactions where request_id=r.id for update;
 next_status:=r.status;
 case
 when operation='propose' and r.status='pending' and r.request_type='swap' and actor=r.owner_id then
  if not exists(select 1 from book_listings where id=offered and owner_id=r.requester_id and status='active' and 'swap'=any(offers))
  then raise exception 'Choose an active swap listing from this reader'; end if;
  insert into swap_proposals(request_id,offered_listing_id) values(r.id,offered);
  next_status:='proposed';
 when operation='accept' and ((r.request_type='swap' and r.status='proposed' and actor=r.requester_id)
  or (r.request_type<>'swap' and r.status='pending' and actor=r.owner_id)) then
  if exists(select 1 from blocks where (blocker_id,blocked_id) in ((r.owner_id,r.requester_id),(r.requester_id,r.owner_id))) then raise exception 'Request unavailable'; end if;
  perform id from book_listings where id in (r.listing_id,proposed_id) order by id for update;
  select * into desired from book_listings where id=r.listing_id;
  if desired.status<>'active' or not r.request_type=any(desired.offers) or (r.request_type='sale' and desired.price is distinct from r.asking_price)
  then raise exception 'The original offer changed or is no longer available'; end if;
  if r.request_type='swap' then
   select * into other_book from book_listings where id=proposed_id;
   if other_book.id is null or other_book.owner_id<>r.requester_id or other_book.status<>'active' or not 'swap'=any(other_book.offers)
   then raise exception 'The proposed book is no longer available'; end if;
  end if;
  update book_listings set status='reserved',updated_at=now() where id in (r.listing_id,proposed_id);
  insert into transactions(request_id,transaction_type) values(r.id,r.request_type) returning * into t;
  insert into conversations(transaction_id) values(t.id);
  next_status:='accepted';
 when operation='decline' and r.status in ('pending','proposed') then next_status:='declined';
 when operation='cancel' and r.status in ('pending','proposed','accepted') then
  if r.status='accepted' then
   if t.owner_confirmed_at is not null or t.requester_confirmed_at is not null then raise exception 'Report an issue after either party confirms'; end if;
   update book_listings set status='active',updated_at=now() where id in (r.listing_id,proposed_id) and status='reserved';
   update transactions set status='cancelled' where id=t.id;
  end if;
  next_status:='cancelled';
 when operation='dispute' and r.status='accepted' then
  insert into reports(reporter_id,reported_user_id,transaction_id,reason) values(actor,recipient,t.id,reason);
  update transactions set status='disputed' where id=t.id;
  next_status:='disputed';
 when operation='confirm' and r.status='accepted' then
  if (actor=r.owner_id and t.owner_confirmed_at is not null) or (actor=r.requester_id and t.requester_confirmed_at is not null) then return r.status; end if;
  update transactions set owner_confirmed_at=case when actor=r.owner_id then now() else owner_confirmed_at end,
  requester_confirmed_at=case when actor=r.requester_id then now() else requester_confirmed_at end where id=t.id returning * into t;
  if t.owner_confirmed_at is not null and t.requester_confirmed_at is not null then
   update transactions set status='completed',completed_at=now() where id=t.id;
   update book_listings set status=case r.request_type when 'sale' then 'sold' when 'swap' then 'swapped' else 'given_away' end::listing_status,
    updated_at=now() where id in (r.listing_id,proposed_id);
   next_status:='completed'; event:='completed';
  end if;
 else raise exception 'This action is unavailable for the current request';
 end case;
 update requests set status=next_status,updated_at=now() where id=r.id;
 insert into transaction_events(request_id,transaction_id,actor_id,event_type) values(r.id,t.id,actor,event);
 perform emit_notice(recipient,'transaction',case event when 'propose' then 'Swap proposal ready' when 'confirm' then 'Completion confirmed by one reader' else 'Request '||next_status end,
 'Open the request to see the latest activity.','/requests/'||r.id,r.id||':'||event||':'||actor,r.id);
 if next_status in ('accepted','completed') and next_status<>r.status then
  perform emit_notice(actor,'transaction','Request '||next_status,'Open the request for details.','/requests/'||r.id,r.id||':'||event||':self:'||actor,r.id);
 end if;
 return next_status;
end $$;

create function send_message(target uuid, content text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); result uuid; recipient uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(actor::text,13));
 select case when r.owner_id=actor then r.requester_id else r.owner_id end into recipient
 from conversations c join transactions t on t.id=c.transaction_id join requests r on r.id=t.request_id
 where c.id=target and t.status='accepted' and actor in (r.requester_id,r.owner_id);
 if recipient is null or exists(select 1 from blocks where (blocker_id,blocked_id) in ((actor,recipient),(recipient,actor))) then raise exception 'Messaging unavailable' using errcode='42501'; end if;
 if (select count(*) from messages where sender_id=actor and created_at>now()-interval '1 minute')>=25 then raise exception 'Message limit reached'; end if;
 insert into messages(conversation_id,sender_id,body) values(target,actor,btrim(content)) returning id into result;
 perform emit_notice(recipient,'message','New message','A reader sent you a message.','/messages/'||target,
  target||':message:'||floor(extract(epoch from now())/300),target);
 return result;
end $$;

create function mark_messages(target uuid) returns void language sql security definer set search_path=public,pg_temp as $$
 update messages set read_at=now() where conversation_id=target and conversation_participant(target) and sender_id<>auth.uid() and read_at is null
$$;
create function mark_notification(target uuid) returns void language sql security definer set search_path=public,pg_temp as $$
 update notifications set read_at=now() where (id=target or target is null) and user_id=auth.uid() and read_at is null
$$;

create function review_transaction(target uuid, stars smallint, text_body text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); counterpart uuid;
begin
 select case when r.owner_id=actor then r.requester_id else r.owner_id end into counterpart
 from transactions t join requests r on r.id=t.request_id where t.id=target and t.status='completed' and actor in (r.owner_id,r.requester_id);
 if counterpart is null then raise exception 'Completed transaction required' using errcode='42501'; end if;
 insert into transaction_reviews(transaction_id,reviewer_id,reviewed_user_id,rating,review)
 values(target,actor,counterpart,stars,text_body)
 on conflict(transaction_id,reviewer_id) do update set rating=excluded.rating,review=excluded.review;
end $$;

create function record_view(target uuid) returns void language sql security definer set search_path=public,pg_temp as $$
 insert into listing_views(listing_id,viewer_id) select id,auth.uid() from book_listings where id=target and status='active' and auth.uid()<>owner_id
 on conflict(listing_id,viewer_id) do update set viewed_at=now() where listing_views.viewed_at<now()-interval '1 day'
$$;
create function react_to_follow() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform emit_notice(new.followed_id,'social','New follower','A reader followed your profile.','/account',new.follower_id||':follow',new.follower_id);
 return new;
end $$;
create trigger follows_added after insert on follows for each row execute function react_to_follow();

create function react_to_wishlist() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into wishlist_activity(listing_id,user_id)
 select id,new.user_id from book_listings where book_id=new.book_id and status='active' and owner_id<>new.user_id
 on conflict do nothing;
 return new;
end $$;
create trigger wishlist_added after insert on wishlists for each row execute function react_to_wishlist();

create function nearby_book_notice() returns trigger language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare person uuid;
begin
 for person in select w.user_id from wishlists w join user_settings s on s.user_id=w.user_id
 join neighborhoods home on home.id=s.location_id join neighborhoods pickup on pickup.id=new.pickup_id
 where w.book_id=new.book_id and w.user_id<>new.owner_id and s.nearby_wishlist and st_dwithin(home.center,pickup.center,s.radius_km*1000)
 loop
 perform emit_notice(person,'wishlist','A wishlist book is nearby','A reader listed a book on your wishlist.','/books/'||new.id,new.id||':wishlist',new.id);
 end loop;
 return new;
end $$;
create trigger nearby_book_added after insert on book_listings for each row execute function nearby_book_notice();

revoke execute on function emit_notice(uuid,text,text,text,text,text,uuid),require_reader(),react_to_follow(),react_to_wishlist(),nearby_book_notice(),
 save_listing(uuid,uuid,book_condition,text,offer_kind[],integer,text,boolean,text,text[]),archive_listing(uuid),
 create_request(uuid,offer_kind),advance_request(uuid,text,uuid,text),send_message(uuid,text),mark_messages(uuid),
 mark_notification(uuid),review_transaction(uuid,smallint,text),record_view(uuid) from public, anon, authenticated;
grant execute on function save_listing(uuid,uuid,book_condition,text,offer_kind[],integer,text,boolean,text,text[]),archive_listing(uuid),
 create_request(uuid,offer_kind),advance_request(uuid,text,uuid,text),send_message(uuid,text),mark_messages(uuid),mark_notification(uuid),
 review_transaction(uuid,smallint,text),record_view(uuid) to authenticated;
