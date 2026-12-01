-- Google accounts may already exist when the application's migrations are first applied.
insert into public.profiles (id, display_name, avatar_url, created_at)
select u.id,
       coalesce(nullif(left(u.raw_user_meta_data->>'full_name', 80), ''), 'Reader'),
       case when u.raw_user_meta_data->>'avatar_url' like 'https://lh3.googleusercontent.com/%'
            then u.raw_user_meta_data->>'avatar_url' end,
       coalesce(u.created_at, now())
from auth.users u
where u.deleted_at is null
on conflict (id) do nothing;

insert into public.user_settings (user_id)
select p.id
from public.profiles p
join auth.users u on u.id = p.id
where u.deleted_at is null
on conflict (user_id) do nothing;
