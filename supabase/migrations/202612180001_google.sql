begin;
alter table public.profiles
 add column if not exists auth_email text,
 add column if not exists verified_phone text,
 alter column whatsapp_ok set default false;
-- phone and email remain editable business contacts.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare mobile text := '+' || nullif(ltrim(new.phone,'+'),'');
begin
 insert into public.profiles(id,auth_email,email,name,phone,verified_phone)
 values(new.id,new.email,new.email,left(coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),80),mobile,
 case when new.phone_confirmed_at is not null then mobile end)
 on conflict(id) do update set auth_email=excluded.auth_email, verified_phone=excluded.verified_phone;
 return new;
end $$;
create trigger sportsalgo_identity_change after update of email,phone,phone_confirmed_at on auth.users
 for each row execute function public.handle_new_user();
update public.profiles p set auth_email=u.email,
 verified_phone=case when u.phone_confirmed_at is not null then '+'||nullif(ltrim(u.phone,'+'),'') end
 from auth.users u where p.id=u.id;
alter table public.bookings add column if not exists request_id uuid,
 add column if not exists follow_up text not null default 'New';
create unique index if not exists booking_request on public.bookings(user_id,request_id);
alter table public.messages add column if not exists follow_up text not null default 'New',
 add column if not exists internal_note text;
revoke all on public.profiles,public.bookings,public.payments,public.events,public.access_codes,public.event_members,public.videos,public.video_purchases,public.messages from public,anon,authenticated;
grant usage on schema public to service_role;
grant select,insert,update on public.profiles,public.bookings,public.payments,public.events,public.access_codes,public.event_members,public.videos,public.video_purchases,public.messages to service_role;
revoke all on function public.redeem_code(text,uuid), public.handle_new_user() from public,anon,authenticated;
grant execute on function public.redeem_code(text,uuid) to service_role;
commit;
