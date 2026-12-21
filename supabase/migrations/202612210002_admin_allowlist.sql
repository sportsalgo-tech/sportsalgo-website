-- Auto-grant admin access for the 3 approved SportsAlgo administrator Google accounts
-- while preserving normal customer profile & website access.

begin;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mobile text := '+' || nullif(ltrim(new.phone, '+'), '');
  approved_admin boolean := (
    (to_jsonb(new)->>'email_confirmed_at') is not null
    and lower(coalesce(new.email, '')) in (
      'sehgal.piyush.91@gmail.com',
      'sanidhya494@gmail.com',
      'bhomeruturaj@gmail.com'
    )
  );
begin
  insert into public.profiles (id, auth_email, email, name, phone, verified_phone, is_admin)
  values (
    new.id,
    new.email,
    new.email,
    left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), 80),
    mobile,
    case when new.phone_confirmed_at is not null then mobile end,
    approved_admin
  )
  on conflict (id) do update set
    auth_email = excluded.auth_email,
    verified_phone = excluded.verified_phone,
    is_admin = public.profiles.is_admin or excluded.is_admin;
  return new;
end $$;

-- Promote any existing verified Google profiles matching the 3 approved emails
update public.profiles p
set is_admin = true
from auth.users u
where p.id = u.id
  and (to_jsonb(u)->>'email_confirmed_at') is not null
  and lower(coalesce(u.email, '')) in (
    'sehgal.piyush.91@gmail.com',
    'sanidhya494@gmail.com',
    'bhomeruturaj@gmail.com'
  );

commit;
