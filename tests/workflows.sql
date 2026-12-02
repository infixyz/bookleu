\set ON_ERROR_STOP on
begin;

create function pg_temp.check_that(assertion boolean, message text) returns void language plpgsql as $$
begin if assertion is distinct from true then raise exception 'Assertion failed: %',message; end if; end $$;
create function pg_temp.reject(command text, pattern text) returns void language plpgsql as $$
begin
 begin execute command;
 exception when others then
  if sqlerrm like pattern then return; end if;
  raise;
 end;
 raise exception 'Unexpectedly succeeded: %',command;
end $$;

insert into auth.users(id,email,raw_user_meta_data) values
 ('90000000-0000-4000-8000-000000000001','alice@bookden.test','{"full_name":"Alice"}'),
 ('90000000-0000-4000-8000-000000000002','bob@bookden.test','{"full_name":"Bob"}'),
 ('90000000-0000-4000-8000-000000000003','carol@bookden.test','{"full_name":"Carol"}');
select pg_temp.check_that((select count(*)=3 from profiles where id::text like '90000000%'),'Auth trigger creates reader profiles');
update profiles set username=lower(display_name) where id::text like '90000000%';
update user_settings set location_id='thamel' where user_id::text like '90000000%';
insert into books(id,title,authors,isbn_13,genres,language) values
 ('90000000-0000-4000-8000-000000000011','Atomic Habits',array['James Clear'],'9780735211292',array['Habits'],'eng'),
 ('90000000-0000-4000-8000-000000000012','Norwegian Wood',array['Haruki Murakami'],null,array['Fiction'],'eng'),
 ('90000000-0000-4000-8000-000000000013','Mountain Stories',array['A Reader'],null,array['History'],'nep');
update books set external_source='isbndb',external_id='9780156012195',cover_url='https://images.isbndb.com/covers/21/95/9780156012195.jpg'
where id='90000000-0000-4000-8000-000000000013';


insert into storage.objects(bucket_id,name) values
 ('book-photos','90000000-0000-4000-8000-000000000001/90000000-0000-4000-8000-000000000011.webp'),
 ('book-photos','90000000-0000-4000-8000-000000000002/90000000-0000-4000-8000-000000000012.webp'),
 ('book-photos','90000000-0000-4000-8000-000000000002/90000000-0000-4000-8000-000000000013.webp');
set local role anon;
select pg_temp.reject('select * from public.requests','%permission denied%');
select pg_temp.reject('select * from public.user_settings','%permission denied%');
select pg_temp.reject('select email from public.profiles','%does not exist%');
select pg_temp.reject('select owner_id from public.book_listings','%permission denied%');
select pg_temp.reject('select storage_path from public.listing_images','%permission denied%');
select pg_temp.reject('select created_by from public.books','%permission denied%');
select pg_temp.reject($q$select public.emit_notice(null,null,null,null,null,null,null)$q$,'%permission denied%');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000001',true);
select pg_temp.check_that((select count(*)=1 from user_settings),'Private settings are owner-only');
select pg_temp.reject($q$update public.book_listings set status='sold'$q$,'%permission denied%');
select save_listing(null,'90000000-0000-4000-8000-000000000011','good','Physical copy',array['swap']::offer_kind[],null,'lazimpat',false,'Fiction',
 array['90000000-0000-4000-8000-000000000001/90000000-0000-4000-8000-000000000011.webp']) as alice_book \gset
insert into bookshelf_entries(book_id,reading_status) values('90000000-0000-4000-8000-000000000011','reading');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000002',true);
select pg_temp.check_that((select count(*)=0 from bookshelf_entries),'Private shelf is hidden');
select save_listing(null,'90000000-0000-4000-8000-000000000012','good','Physical copy',array['sale','swap']::offer_kind[],450,'thamel',false,'',
 array['90000000-0000-4000-8000-000000000002/90000000-0000-4000-8000-000000000012.webp']) as bob_book \gset
select pg_temp.reject($q$select save_listing(null,'90000000-0000-4000-8000-000000000012','good','',array['swap']::offer_kind[],null,'thamel',false,'',array[]::text[])$q$,'%there is no catalog cover%');
select save_listing(null,'90000000-0000-4000-8000-000000000013','fair','Physical copy',array['giveaway']::offer_kind[],null,'pokhara',false,'',
 array[]::text[]) as gift_book \gset
select pg_temp.check_that((select photo is null and cover_url like 'https://images.isbndb.com/%' from discover_books(mode=>'giveaway') where id=:'gift_book'),'Cover-only listing uses the trusted catalog cover');
select save_listing(:'gift_book',null,'fair','Physical copy',array['giveaway']::offer_kind[],null,'pokhara',false,'',
 array['90000000-0000-4000-8000-000000000002/90000000-0000-4000-8000-000000000013.webp']);
select pg_temp.check_that((select photo is not null from discover_books(mode=>'giveaway') where id=:'gift_book'),'Owner can replace catalog cover with a photo');
select save_listing(:'gift_book',null,'fair','Physical copy',array['giveaway']::offer_kind[],null,'pokhara',false,'',array[]::text[]);
select pg_temp.check_that((select photo is null and cover_url is not null from discover_books(mode=>'giveaway') where id=:'gift_book'),'Owner can switch back to the catalog cover');

select save_listing(:'bob_book',null,'like_new','Updated copy',array['sale','swap']::offer_kind[],500,'thamel',true,'Fiction',
 array['90000000-0000-4000-8000-000000000002/90000000-0000-4000-8000-000000000012.webp']);
select pg_temp.check_that((select price=500 and condition='like_new' and delivery from book_listings where id=:'bob_book'),'Owner can edit a listing');
reset role;
update book_listings set created_at=now()-interval '1 hour' where id=:'bob_book';
update book_listings set created_at=now()-interval '30 minutes' where id=:'alice_book';
set local role anon;
select pg_temp.check_that((select id=:'bob_book' from discover_books(area=>'thamel',radius=>5) limit 1),'Nearest is default');
select pg_temp.check_that((select id=:'alice_book' from discover_books(area=>'thamel',radius=>5,ordering=>'recent',mode=>'swap') limit 1),'Recent sort and swap filter compose');
select pg_temp.check_that((select count(*)=0 from discover_books(area=>'thamel',radius=>5,mode=>'giveaway')),'Radius excludes distant cities');
select pg_temp.check_that((select count(*)=1 from discover_books(term=>'Atomic Habit')),'Partial book title finds a listing');
select pg_temp.check_that((select count(*)=3 from book_listings where id in (:'alice_book',:'bob_book',:'gift_book')),'Guests can browse public listings');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000003',true);
select pg_temp.reject(format('select create_request(%L,%L)',:'bob_book','swap'),'%Publish a swap listing%');
select create_request(:'bob_book','sale') as competing_sale \gset
select create_request(:'gift_book','giveaway') as gift_request \gset
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000001',true);
select pg_temp.reject(format('select create_request(%L,%L)',:'alice_book','swap'),'%offer is unavailable%');
select pg_temp.reject(format('select save_listing(%L,null,%L,%L,array[%L]::offer_kind[],null,%L,false,%L,array[%L])',:'bob_book','good','','swap','thamel','',
 '90000000-0000-4000-8000-000000000001/90000000-0000-4000-8000-000000000011.webp'),'%unavailable for editing%');
select create_request(:'bob_book','swap') as swap_request \gset
select pg_temp.reject('select owner_id from public.requests','%permission denied%');
select pg_temp.reject('select actor_id from public.transaction_events','%permission denied%');
select pg_temp.check_that((select counterpart is null and not incoming from request_access(:'swap_request')),'Requester cannot identify owner before acceptance');
select pg_temp.reject(format('select create_request(%L,%L)',:'bob_book','swap'),'%duplicate key%');
select pg_temp.reject(format('select advance_request(%L,%L)',:'swap_request','accept'),'%unavailable for the current%');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000002',true);
select pg_temp.check_that((select count(*)=1 from notifications where related_entity_id=:'swap_request' and type='request'),'Owner receives swap notification');
select pg_temp.check_that((select counterpart is null and incoming from request_access(:'swap_request')),'Owner cannot identify requester before acceptance');
select pg_temp.check_that((select id=:'alice_book' from request_swap_options(:'swap_request')),'Owner sees eligible titles without identity');
select pg_temp.check_that(advance_request(:'swap_request','propose',:'alice_book')='proposed','Owner proposes requester book');
select pg_temp.check_that(advance_request(:'gift_request','accept')='accepted','Owner accepts giveaway request');
select pg_temp.check_that(advance_request(:'gift_request','confirm')='accepted','One confirmation is insufficient');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000003',true);
select pg_temp.check_that(advance_request(:'gift_request','confirm')='completed','Second confirmation completes giveaway');
select pg_temp.check_that((select status='given_away' from book_listings where id=:'gift_book'),'Giveaway listing leaves active availability');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000001',true);
select pg_temp.check_that(advance_request(:'swap_request','accept')='accepted','Requester accepts proposed swap');
select pg_temp.check_that((select counterpart='90000000-0000-4000-8000-000000000002' from request_access(:'swap_request')),'Requester can identify counterpart after acceptance');
select c.id as chat from conversations c join transactions t on t.id=c.transaction_id where t.request_id=:'swap_request' \gset
select pg_temp.check_that((select count(*)=2 from book_listings where id in (:'alice_book',:'bob_book') and status='reserved'),'Both listings are reserved atomically');
select send_message(:'chat','Meet at the library?');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000003',true);
select pg_temp.check_that((select count(*)=0 from messages where conversation_id=:'chat'),'Third parties cannot read chat');
select pg_temp.check_that((select count(*)=0 from request_access(:'swap_request')),'Unrelated users cannot identify either participant');
select pg_temp.reject(format('select send_message(%L,%L)',:'chat','unauthorized'),'%Messaging unavailable%');
select pg_temp.reject(format('select advance_request(%L,%L)',:'swap_request','cancel'),'%Request unavailable%');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000002',true);
select pg_temp.reject(format('select advance_request(%L,%L)',:'competing_sale','accept'),'%no longer available%');
select mark_messages(:'chat');
select pg_temp.check_that((select count(*)=1 from messages where conversation_id=:'chat' and read_at is not null),'Counterparty can mark incoming messages read');
select pg_temp.check_that(advance_request(:'swap_request','confirm')='accepted','Swap stays accepted after one confirmation');
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000001',true);
select pg_temp.check_that(advance_request(:'swap_request','confirm')='completed','Swap completes after both confirmations');
select pg_temp.check_that((select count(*)=2 from book_listings where id in (:'alice_book',:'bob_book') and status='swapped'),'Both physical copies marked swapped');
select pg_temp.check_that((select count(*)=4 from transaction_events where request_id=:'swap_request' and event_type in ('requested','propose','accept','completed')),'Workflow has persistent audit trail');
reset role;
select pg_temp.check_that((select count(*)>=1 from email_outbox e join notifications n on n.id=e.notification_id where n.related_entity_id=:'swap_request'),'Transactional notification enters email queue');
rollback;
