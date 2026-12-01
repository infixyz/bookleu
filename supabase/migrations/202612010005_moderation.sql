set search_path=public,extensions;
grant update(user_id,book_id) on bookshelf_entries to authenticated;
grant update(reviewer_id,book_id) on book_reviews to authenticated;

create table catalog_limits(
 user_id uuid primary key references profiles on delete cascade,
 window_start timestamptz not null,
 searches integer not null check(searches between 1 and 30)
);
alter table catalog_limits enable row level security;
revoke all on catalog_limits from anon,authenticated;
create function allow_catalog_search() returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); bucket timestamptz:=date_trunc('minute',now());
begin
 insert into catalog_limits(user_id,window_start,searches) values(actor,bucket,1)
 on conflict(user_id) do update set
  window_start=excluded.window_start,
  searches=case when catalog_limits.window_start<excluded.window_start then 1 else catalog_limits.searches+1 end
 where catalog_limits.window_start<excluded.window_start or catalog_limits.searches<30;
 return found;
end $$;
revoke execute on function allow_catalog_search() from public,anon,authenticated;
grant execute on function allow_catalog_search() to authenticated;

create function release_disputed_exchange(target uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=require_reader(); r requests; t transactions; offered uuid;
begin
 if not is_admin() then raise exception 'Moderator required' using errcode='42501'; end if;
 select r0.* into r from requests r0 join transactions t0 on t0.request_id=r0.id
 where t0.id=target for update of r0;
 if r.id is null or r.status<>'disputed' then raise exception 'This exchange is no longer disputed'; end if;
 select * into t from transactions where id=target for update;
 select offered_listing_id into offered from swap_proposals where request_id=r.id;
 perform id from book_listings where id in (r.listing_id,offered) order by id for update;
 update book_listings set status='active',updated_at=now() where id in (r.listing_id,offered) and status='reserved';
 update requests set status='cancelled',updated_at=now() where id=r.id;
 update transactions set status='cancelled' where id=t.id;
 update reports set status='closed' where transaction_id=t.id and status='open';
 insert into transaction_events(request_id,transaction_id,actor_id,event_type) values(r.id,t.id,actor,'moderator_released');
 perform emit_notice(r.owner_id,'transaction','Disputed exchange closed','A moderator canceled the exchange and released its listings.','/requests/'||r.id,r.id||':moderator_released',r.id);
 perform emit_notice(r.requester_id,'transaction','Disputed exchange closed','A moderator canceled the exchange and released its listings.','/requests/'||r.id,r.id||':moderator_released',r.id);
end $$;
revoke execute on function release_disputed_exchange(uuid) from public,anon,authenticated;
grant execute on function release_disputed_exchange(uuid) to authenticated;
