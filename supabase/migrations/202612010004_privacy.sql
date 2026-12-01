set search_path=public,extensions;
create function public.can_view_reserved_listing(target uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(
  select 1 from requests r left join swap_proposals p on p.request_id=r.id
  where target in (r.listing_id,p.offered_listing_id) and r.status in ('accepted','disputed')
  and auth.uid() in (r.owner_id,r.requester_id)
 )
$$;
revoke execute on function can_view_reserved_listing(uuid) from public, anon, authenticated;
grant execute on function can_view_reserved_listing(uuid) to anon,authenticated;
drop policy listings_read on book_listings;
create policy listings_read on book_listings for select using (
 status not in ('archived','reserved') or owner_id=auth.uid() or can_view_reserved_listing(id)
);
create policy user_images_select on storage.objects for select to authenticated using (
 bucket_id in ('book-photos','avatars') and (storage.foldername(name))[1]=auth.uid()::text
);
revoke select on transaction_reviews from anon,authenticated;
grant select(reviewer_id,reviewed_user_id,rating,review,created_at) on transaction_reviews to anon,authenticated;
