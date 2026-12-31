-- ============================================================================
-- SportsAlgo V4 — Complete Unified & Idempotent Supabase Schema
-- ============================================================================
-- Includes:
--   1. Core Identity, Bookings, Events, Access Codes, Videos & Payments
--   2. V4 Customer Portal, Video Entitlements, Live Streaming & Audit Logs
--   3. Admin PWA VAPID Web Push Subscriptions & Transactional Outbox
--   4. Row-Level Security (RLS), Triggers, RPCs & Least-Privilege Grants
--
-- Safe to run on an empty project OR an existing SportsAlgo Supabase database.
-- ============================================================================

begin;

create extension if not exists pgcrypto;

-- ───────────────────────── shared trigger helper
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end
$$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  phone           text,
  verified_phone  text,
  name            text,
  email           text,
  auth_email      text,
  team            text,
  city            text,
  preferred_sport text,
  club_or_academy text,
  customer_type   text,
  avatar_url      text,
  whatsapp_ok     boolean default false,
  is_admin        boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.profiles
  add column if not exists auth_email text,
  add column if not exists verified_phone text,
  add column if not exists city text,
  add column if not exists preferred_sport text,
  add column if not exists club_or_academy text,
  add column if not exists customer_type text,
  add column if not exists avatar_url text,
  alter column whatsapp_ok set default false;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- 2. BOOKINGS
-- ============================================================================
create table if not exists public.bookings (
  id                uuid primary key default gen_random_uuid(),
  ref               text unique not null,
  user_id           uuid not null references public.profiles(id) on delete restrict,
  kind              text not null check (kind in ('team', 'event')),
  status            text not null default 'requested'
                    check (status in ('requested', 'awaiting_advance', 'booked', 'awaiting_balance', 'completed', 'cancelled')),
  service           text,
  sport             text,
  match_date        date,
  kickoff           text,
  hours             numeric,
  ground            text,
  map_pin           text,
  details           jsonb not null default '{}'::jsonb,
  estimated_total   integer,
  total_amount      integer,
  advance_amount    integer,
  amount_paid       integer not null default 0,
  admin_note        text,
  internal_note     text,
  coordinator_name  text,
  coordinator_phone text,
  request_id        uuid,
  follow_up         text not null default 'New',
  confirmed_at      timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

alter table public.bookings
  add column if not exists request_id uuid,
  add column if not exists follow_up text not null default 'New',
  add column if not exists coordinator_name text,
  add column if not exists coordinator_phone text;

create index if not exists bookings_user_idx on public.bookings(user_id, created_at desc);
create index if not exists bookings_status_idx on public.bookings(status, created_at desc);
create unique index if not exists booking_request on public.bookings(user_id, request_id);

drop trigger if exists bookings_touch on public.bookings;
create trigger bookings_touch
  before update on public.bookings
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- 3. EVENTS, ACCESS CODES & MEMBERSHIPS
-- ============================================================================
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
  code        text primary key,
  event_id    uuid not null references public.events(id) on delete cascade,
  max_uses    integer,
  uses        integer not null default 0,
  expires_at  timestamptz,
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

-- ============================================================================
-- 4. VIDEOS & ENTITLEMENTS
-- ============================================================================
create table if not exists public.videos (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null,
  booking_id         uuid references public.bookings(id) on delete cascade,
  event_id           uuid references public.events(id) on delete cascade,
  provider           text not null default 'youtube' check (provider in ('youtube', 'bunny')),
  full_ref           text not null,
  teaser_youtube_id  text,
  price              integer,
  recorded_on        date,
  duration_label     text,
  content_type       text not null default 'full_match',
  description        text,
  thumbnail_url      text,
  delivery_status    text not null default 'published',
  published          boolean not null default true,
  published_at       timestamptz,
  created_by         uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (booking_id is not null or event_id is not null)
);

alter table public.videos
  add column if not exists content_type text not null default 'full_match',
  add column if not exists description text,
  add column if not exists thumbnail_url text,
  add column if not exists delivery_status text not null default 'published',
  add column if not exists published_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'videos_content_type_check') then
    alter table public.videos add constraint videos_content_type_check
      check (content_type in (
        'full_match', 'match_highlights', 'individual_highlights',
        'team_highlights', 'performance_analysis', 'match_replay', 'other'
      ));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'videos_delivery_status_check') then
    alter table public.videos add constraint videos_delivery_status_check
      check (delivery_status in ('draft', 'published', 'revoked'));
  end if;
end $$;

create index if not exists videos_booking_idx on public.videos(booking_id);
create index if not exists videos_event_idx on public.videos(event_id);

drop trigger if exists videos_touch on public.videos;
create trigger videos_touch
  before update on public.videos
  for each row execute function public.touch_updated_at();

create table if not exists public.video_entitlements (
  id          uuid primary key default gen_random_uuid(),
  video_id    uuid not null references public.videos(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  booking_id  uuid references public.bookings(id) on delete cascade,
  granted_by  uuid references public.profiles(id) on delete set null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  unique (video_id, user_id)
);
create index if not exists video_entitlements_user_idx on public.video_entitlements(user_id, revoked_at);
create index if not exists video_entitlements_booking_idx on public.video_entitlements(booking_id);

-- ============================================================================
-- 5. PAYMENTS & VIDEO PURCHASES
-- ============================================================================
create table if not exists public.payments (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles(id) on delete restrict,
  booking_id           uuid references public.bookings(id) on delete restrict,
  video_id             uuid references public.videos(id) on delete restrict,
  purpose              text not null check (purpose in ('advance', 'balance', 'full', 'video')),
  amount               integer not null,
  status               text not null default 'created' check (status in ('created', 'paid', 'failed')),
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

-- ============================================================================
-- 6. CONTACT MESSAGES & ADMIN AUDIT LOGS
-- ============================================================================
create table if not exists public.messages (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles(id) on delete set null,
  topic         text,
  name          text,
  email         text,
  phone         text,
  body          text,
  follow_up     text not null default 'New',
  internal_note text,
  created_at    timestamptz not null default now()
);

alter table public.messages
  add column if not exists follow_up text not null default 'New',
  add column if not exists internal_note text;

create table if not exists public.admin_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid references public.profiles(id) on delete set null,
  admin_email text,
  action      text not null,
  entity_type text not null,
  entity_id   text not null,
  booking_id  uuid references public.bookings(id) on delete set null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs(created_at desc);
create index if not exists admin_audit_logs_booking_idx on public.admin_audit_logs(booking_id, created_at desc);

-- ============================================================================
-- 7. LIVE STREAMS & IN-APP LIVE NOTIFICATIONS
-- ============================================================================
create table if not exists public.live_streams (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid references public.events(id) on delete set null,
  booking_id       uuid references public.bookings(id) on delete set null,
  title            text not null,
  home_team        text,
  away_team        text,
  sport            text,
  competition      text,
  venue            text,
  provider         text not null default 'xbotgo'
                   check (provider in ('xbotgo', 'youtube_live', 'pixellot', 'other')),
  playback_url     text not null,
  thumbnail_url    text,
  visibility       text not null default 'authenticated_all'
                   check (visibility in ('authenticated_all', 'booking_restricted')),
  status           text not null default 'scheduled'
                   check (status in ('draft', 'scheduled', 'live', 'ended', 'cancelled', 'archived')),
  provider_status  text,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  ended_at         timestamptz,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists live_streams_window_idx on public.live_streams(status, starts_at, ends_at);
create index if not exists live_streams_booking_idx on public.live_streams(booking_id);

drop trigger if exists live_streams_touch on public.live_streams;
create trigger live_streams_touch
  before update on public.live_streams
  for each row execute function public.touch_updated_at();

create table if not exists public.live_notifications (
  id               uuid primary key default gen_random_uuid(),
  stream_id        uuid not null references public.live_streams(id) on delete cascade,
  booking_id       uuid references public.bookings(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  message          text not null default 'Your game is now live!',
  active           boolean not null default true,
  delivery_channel text not null default 'in_app',
  external_status  text not null default 'pending',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (stream_id, user_id)
);
create index if not exists live_notifications_user_idx on public.live_notifications(user_id, active);
create index if not exists live_notifications_booking_idx on public.live_notifications(booking_id, active);

drop trigger if exists live_notifications_touch on public.live_notifications;
create trigger live_notifications_touch
  before update on public.live_notifications
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- 8. ADMIN PWA VAPID WEB PUSH SUBSCRIPTIONS & TRANSACTIONAL OUTBOX
-- ============================================================================
create table if not exists public.admin_push_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  endpoint         text not null unique,
  p256dh           text not null,
  auth             text not null,
  device_label     text,
  active           boolean not null default true,
  expires_at       timestamptz,
  last_accepted_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists admin_push_subs_user_active_idx
  on public.admin_push_subscriptions(user_id, active);

drop trigger if exists admin_push_subscriptions_touch on public.admin_push_subscriptions;
create trigger admin_push_subscriptions_touch
  before update on public.admin_push_subscriptions
  for each row execute function public.touch_updated_at();

create table if not exists public.notification_events (
  id               uuid primary key default gen_random_uuid(),
  booking_id       uuid references public.bookings(id) on delete cascade,
  event_type       text not null check (event_type in ('BOOKING_CREATED')),
  event_key        text not null unique,
  payload          jsonb not null default '{}'::jsonb,
  status           text not null default 'pending'
                   check (status in ('pending', 'processing', 'completed', 'partial', 'failed')),
  attempts         integer not null default 0 check (attempts >= 0 and attempts <= 10),
  next_retry_at    timestamptz not null default now(),
  lease_expires_at timestamptz,
  claim_token      uuid,
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  completed_at     timestamptz
);
create index if not exists notification_events_due_idx
  on public.notification_events(status, next_retry_at);
create index if not exists notification_events_booking_idx
  on public.notification_events(booking_id);

drop trigger if exists notification_events_touch on public.notification_events;
create trigger notification_events_touch
  before update on public.notification_events
  for each row execute function public.touch_updated_at();

create table if not exists public.notification_deliveries (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.notification_events(id) on delete cascade,
  subscription_id  uuid not null references public.admin_push_subscriptions(id) on delete cascade,
  channel          text not null default 'web_push' check (channel in ('web_push')),
  status           text not null default 'pending'
                   check (status in ('pending', 'processing', 'sent', 'retry', 'failed', 'expired')),
  attempts         integer not null default 0 check (attempts >= 0 and attempts <= 10),
  last_attempt_at  timestamptz,
  next_retry_at    timestamptz not null default now(),
  lease_expires_at timestamptz,
  claim_token      uuid,
  provider_status  integer,
  error_summary    text,
  accepted_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (event_id, subscription_id)
);
create index if not exists notification_deliveries_due_idx
  on public.notification_deliveries(status, next_retry_at);

drop trigger if exists notification_deliveries_touch on public.notification_deliveries;
create trigger notification_deliveries_touch
  before update on public.notification_deliveries
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- 9. FUNCTIONS, TRIGGERS & RPCs
-- ============================================================================

-- 9a. User provisioning & approved admin allowlist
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
end
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists sportsalgo_identity_change on auth.users;
create trigger sportsalgo_identity_change
  after update of email, phone, phone_confirmed_at on auth.users
  for each row execute function public.handle_new_user();

-- 9b. Atomic event access code redemption
create or replace function public.redeem_code(p_code text, p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c public.access_codes%rowtype;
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
end
$$;

-- 9c. Payment settlement trigger
create or replace function public.apply_receipt() returns trigger
language plpgsql set search_path = '' as $$
declare
  b public.bookings%rowtype;
  paid integer;
begin
  if new.status <> 'paid' or (tg_op = 'UPDATE' and old.status = 'paid') then
    return new;
  end if;
  if new.amount <= 0 or new.razorpay_payment_id is null then
    raise exception 'Invalid receipt';
  end if;
  if new.purpose = 'video' then
    if not exists (
      select 1 from public.videos v
      join public.event_members m on m.event_id = v.event_id
      where v.id = new.video_id and m.user_id = new.user_id and v.published and v.price = new.amount
    ) then
      raise exception 'Invalid purchase';
    end if;
    insert into public.video_purchases(user_id, video_id, payment_id)
    values (new.user_id, new.video_id, new.id)
    on conflict (video_id, user_id) do nothing;
  else
    select * into strict b from public.bookings
    where id = new.booking_id and user_id = new.user_id
    for update;
    paid := b.amount_paid + new.amount;
    if b.status not in ('awaiting_advance', 'booked', 'awaiting_balance')
       or b.total_amount is null or paid > b.total_amount then
      raise exception 'Receipt requires reconciliation';
    end if;
    update public.bookings set
      amount_paid = paid,
      status = case
        when b.status = 'awaiting_advance' and paid >= b.advance_amount then 'booked'
        when b.status = 'awaiting_balance' and paid = b.total_amount then 'completed'
        else b.status
      end,
      completed_at = case
        when b.status = 'awaiting_balance' and paid = b.total_amount then now()
        else b.completed_at
      end
    where id = b.id;
  end if;
  return new;
end
$$;

drop trigger if exists apply_receipt on public.payments;
create trigger apply_receipt
  after insert or update of status on public.payments
  for each row execute function public.apply_receipt();

-- 9d. Atomic transactional outbox trigger for new bookings
create or replace function public.enqueue_booking_created_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'requested' and new.created_at >= (now() - interval '15 minutes') then
    insert into public.notification_events (booking_id, event_type, event_key, payload)
    values (
      new.id,
      'BOOKING_CREATED',
      'BOOKING_CREATED:' || new.id::text,
      jsonb_build_object('ref', new.ref, 'url', '/admin/bookings?ref=' || new.ref)
    )
    on conflict (event_key) do nothing;
  end if;
  return new;
end
$$;

drop trigger if exists bookings_enqueue_notification on public.bookings;
create trigger bookings_enqueue_notification
  after insert on public.bookings
  for each row execute function public.enqueue_booking_created_notification();

-- 9e. Concurrency-safe event claiming RPC (SKIP LOCKED + lease + claim token)
create or replace function public.claim_due_notification_events(
  p_limit integer default 10,
  p_lease_seconds integer default 60
)
returns setof public.notification_events
language plpgsql security definer set search_path = '' as $$
declare
  v_token uuid := gen_random_uuid();
begin
  return query
  with due as (
    select e.id
    from public.notification_events e
    where (
      (e.status in ('pending', 'partial') and e.next_retry_at <= now() and e.attempts < 5)
      or (e.status = 'processing' and e.lease_expires_at is not null and e.lease_expires_at < now() and e.attempts < 5)
    )
    order by e.created_at asc
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update of e skip locked
  )
  update public.notification_events e
  set
    status = 'processing',
    claim_token = v_token,
    lease_expires_at = now() + make_interval(secs => greatest(10, coalesce(p_lease_seconds, 60))),
    attempts = e.attempts + 1
  from due
  where e.id = due.id
  returning e.*;
end
$$;

-- ============================================================================
-- 10. ROW-LEVEL SECURITY & LEAST-PRIVILEGE GRANTS
-- ============================================================================
alter table public.profiles                 enable row level security;
alter table public.bookings                 enable row level security;
alter table public.events                   enable row level security;
alter table public.access_codes             enable row level security;
alter table public.event_members            enable row level security;
alter table public.videos                   enable row level security;
alter table public.video_entitlements       enable row level security;
alter table public.payments                 enable row level security;
alter table public.video_purchases          enable row level security;
alter table public.messages                 enable row level security;
alter table public.admin_audit_logs         enable row level security;
alter table public.live_streams             enable row level security;
alter table public.live_notifications       enable row level security;
alter table public.admin_push_subscriptions enable row level security;
alter table public.notification_events      enable row level security;
alter table public.notification_deliveries  enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "own bookings" on public.bookings;
create policy "own bookings" on public.bookings
  for select using (auth.uid() = user_id);

drop policy if exists "own payments" on public.payments;
create policy "own payments" on public.payments
  for select using (auth.uid() = user_id);

drop policy if exists "own memberships" on public.event_members;
create policy "own memberships" on public.event_members
  for select using (auth.uid() = user_id);

drop policy if exists "own video entitlements" on public.video_entitlements;
create policy "own video entitlements" on public.video_entitlements
  for select using (auth.uid() = user_id and revoked_at is null);

drop policy if exists "own live notifications" on public.live_notifications;
create policy "own live notifications" on public.live_notifications
  for select using (auth.uid() = user_id);

revoke all on
  public.profiles,
  public.bookings,
  public.events,
  public.access_codes,
  public.event_members,
  public.videos,
  public.video_entitlements,
  public.payments,
  public.video_purchases,
  public.messages,
  public.admin_audit_logs,
  public.live_streams,
  public.live_notifications,
  public.admin_push_subscriptions,
  public.notification_events,
  public.notification_deliveries
  from public, anon, authenticated;

grant usage on schema public to service_role;

grant select, insert, update on
  public.profiles,
  public.bookings,
  public.payments,
  public.events,
  public.access_codes,
  public.event_members,
  public.video_purchases,
  public.messages
  to service_role;

grant select, insert, update, delete on
  public.videos,
  public.video_entitlements,
  public.live_streams,
  public.live_notifications,
  public.admin_audit_logs,
  public.admin_push_subscriptions,
  public.notification_events,
  public.notification_deliveries,
  public.email_templates
  to service_role;

revoke all on function
  public.redeem_code(text, uuid),
  public.handle_new_user(),
  public.apply_receipt(),
  public.enqueue_booking_created_notification(),
  public.claim_due_notification_events(integer, integer)
  from public, anon, authenticated;

grant execute on function
  public.redeem_code(text, uuid),
  public.claim_due_notification_events(integer, integer)
  to service_role;

create table if not exists public.email_templates (
  key               text primary key,
  subject_template  text not null,
  eyebrow           text not null default '',
  title_template    text not null,
  lead_template     text not null,
  cta_label         text not null default '',
  updated_by        uuid references public.profiles(id) on delete set null,
  updated_at        timestamptz not null default now()
);

alter table public.email_templates enable row level security;

revoke all on table public.email_templates from public, anon, authenticated;

create table if not exists public.pricing_settings (
  id                   text primary key default 'default' check (id = 'default'),
  coverage_off         integer not null default 1600 check (coverage_off >= 100),
  coverage_peak        integer not null default 1600 check (coverage_peak >= 100),
  highlights_off       integer not null default 1920 check (highlights_off >= 100),
  highlights_peak      integer not null default 2400 check (highlights_peak >= 100),
  complete_off         integer not null default 4000 check (complete_off >= 100),
  complete_peak        integer not null default 4000 check (complete_peak >= 100),
  partner_discount_pct integer not null default 10 check (partner_discount_pct >= 0 and partner_discount_pct <= 90),
  updated_by           uuid references public.profiles(id) on delete set null,
  updated_at           timestamptz not null default now()
);

insert into public.pricing_settings (id)
values ('default')
on conflict (id) do nothing;

alter table public.pricing_settings enable row level security;

revoke all on table public.pricing_settings from public, anon, authenticated;
grant select, insert, update, delete on table public.pricing_settings to service_role;

commit;
