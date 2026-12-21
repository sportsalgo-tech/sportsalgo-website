-- Baseline only. Apply all versioned migrations in order before granting application access.
-- SportsAlgo accounts, bookings, payments and videos.
-- Empty projects only. Never reapply after migrations.
-- The Google migration replaces the original trigger and restricts all business data to the API.

create extension if not exists pgcrypto;

-- ───────────────────────── people
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  phone       text,                       -- +919876543210, copied from the login
  name        text,
  email       text,
  team        text,
  whatsapp_ok boolean default false,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ───────────────────────── bookings
-- kind: 'team' (team/player booking) or 'event' (school, venue, academy, organiser)
-- status flow:
--   requested → (team) awaiting_advance → booked → awaiting_balance → completed
--   requested → (event) quoted = awaiting_advance … same from there
--   any → cancelled
create table if not exists public.bookings (
  id               uuid primary key default gen_random_uuid(),
  ref              text unique not null,               -- SA-0712-4821
  user_id          uuid not null references public.profiles(id) on delete restrict,
  kind             text not null check (kind in ('team','event')),
  status           text not null default 'requested'
                   check (status in ('requested','awaiting_advance','booked','awaiting_balance','completed','cancelled')),
  service          text,
  sport            text,
  match_date       date,                               -- first date for events
  kickoff          text,
  hours            numeric,
  ground           text,
  map_pin          text,
  details          jsonb not null default '{}'::jsonb, -- everything the form sent (event dates, org name, notes…)
  estimated_total  integer,                            -- ₹, what the website calculated
  total_amount     integer,                            -- ₹, what SportsAlgo confirmed (set by admin)
  advance_amount   integer,                            -- ₹
  amount_paid      integer not null default 0,         -- ₹, sum of paid payments
  admin_note       text,                               -- shown to the customer (e.g. quote notes)
  internal_note    text,                               -- admins only
  confirmed_at     timestamptz,
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists bookings_user_idx on public.bookings(user_id, created_at desc);
create index if not exists bookings_status_idx on public.bookings(status, created_at desc);

-- ───────────────────────── events (tournaments, leagues, school days) and access codes
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  organiser   text,
  venue       text,
  event_date  date,
  booking_id  uuid references public.bookings(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.access_codes (
  code        text primary key,                -- GPL-W26-7K2Q (stored upper-case)
  event_id    uuid not null references public.events(id) on delete cascade,
  max_uses    integer,                         -- null = unlimited
  uses        integer not null default 0,
  expires_at  timestamptz,                     -- null = never
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.event_members (
  event_id    uuid not null references public.events(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  via_code    text,
  granted_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- ───────────────────────── videos
-- A video belongs to a booking (the team's own match) or to an event (shared through a code).
-- provider 'youtube': full_ref = YouTube video id (unlisted). Anyone given the id can share it.
-- provider 'bunny':   full_ref = Bunny Stream video id; the API hands out links that expire.
-- Use 'bunny' for paid videos. teaser_youtube_id = the 1-minute teaser shown while locked.
create table if not exists public.videos (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null,
  booking_id         uuid references public.bookings(id) on delete cascade,
  event_id           uuid references public.events(id) on delete cascade,
  provider           text not null default 'youtube' check (provider in ('youtube','bunny')),
  full_ref           text not null,
  teaser_youtube_id  text,
  price              integer,                  -- ₹; null or 0 = free for people with access
  recorded_on        date,
  duration_label     text,                     -- "1:32:10"
  published          boolean not null default true,
  created_at         timestamptz not null default now(),
  check (booking_id is not null or event_id is not null)
);
create index if not exists videos_booking_idx on public.videos(booking_id);
create index if not exists videos_event_idx on public.videos(event_id);

-- ───────────────────────── payments (Razorpay)
-- purpose: 'advance' | 'balance' | 'full' (booking) or 'video' (paid video)
create table if not exists public.payments (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles(id) on delete restrict,
  booking_id           uuid references public.bookings(id) on delete restrict,
  video_id             uuid references public.videos(id) on delete restrict,
  purpose              text not null check (purpose in ('advance','balance','full','video')),
  amount               integer not null,       -- ₹
  status               text not null default 'created' check (status in ('created','paid','failed')),
  razorpay_order_id    text unique,
  razorpay_payment_id  text unique,
  created_at           timestamptz not null default now(),
  paid_at              timestamptz
);
create index if not exists payments_user_idx on public.payments(user_id, created_at desc);

create table if not exists public.video_purchases (
  video_id    uuid not null references public.videos(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  payment_id  uuid references public.payments(id),
  created_at  timestamptz not null default now(),
  primary key (video_id, user_id)
);

-- Messages from the contact form (also emailed to SportsAlgo)
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  topic       text,
  name        text,
  email       text,
  phone       text,
  body        text,
  created_at  timestamptz not null default now()
);

-- ───────────────────────── housekeeping
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists bookings_touch on public.bookings;
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();

-- New login → profile row with the verified phone number.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, phone) values (new.id, case when new.phone is null or new.phone = '' then null else '+' || ltrim(new.phone, '+') end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Atomic code redemption (used by /api/redeem through the service role).
create or replace function public.redeem_code(p_code text, p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare c public.access_codes%rowtype;
begin
  select * into c from public.access_codes where code = upper(trim(p_code)) for update;
  if not found or not c.active then raise exception 'invalid_code'; end if;
  if c.expires_at is not null and c.expires_at < now() then raise exception 'expired_code'; end if;
  if exists (select 1 from public.event_members where event_id = c.event_id and user_id = p_user) then
    return c.event_id;
  end if;
  if c.max_uses is not null and c.uses >= c.max_uses then raise exception 'code_used_up'; end if;
  update public.access_codes set uses = uses + 1 where code = c.code;
  insert into public.event_members (event_id, user_id, via_code) values (c.event_id, p_user, c.code);
  return c.event_id;
end $$;
revoke all on function public.redeem_code(text, uuid) from public, anon, authenticated;

-- ───────────────────────── row-level security
alter table public.profiles        enable row level security;
alter table public.bookings        enable row level security;
alter table public.events          enable row level security;
alter table public.access_codes    enable row level security;
alter table public.event_members   enable row level security;
alter table public.videos          enable row level security;
alter table public.payments        enable row level security;
alter table public.video_purchases enable row level security;
alter table public.messages        enable row level security;

-- Customers read their own rows. No insert/update/delete policies: all writes go through /api.
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select using (auth.uid() = id);
drop policy if exists "own bookings" on public.bookings;
create policy "own bookings" on public.bookings for select using (auth.uid() = user_id);
drop policy if exists "own payments" on public.payments;
create policy "own payments" on public.payments for select using (auth.uid() = user_id);
drop policy if exists "own memberships" on public.event_members;
create policy "own memberships" on public.event_members for select using (auth.uid() = user_id);
-- events, access_codes, videos, video_purchases, messages: no browser access at all (API only).
