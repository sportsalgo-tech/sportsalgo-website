-- SportsAlgo V4: Customer Portal, Video Delivery, Live Streaming & Audit Logs
-- Additive, idempotent migration. Preserves existing tables, triggers, and RLS.

begin;

-- 1. Extend profiles with optional customer portal fields
alter table public.profiles
  add column if not exists city text,
  add column if not exists preferred_sport text,
  add column if not exists club_or_academy text,
  add column if not exists customer_type text,
  add column if not exists avatar_url text;

-- 2. Extend bookings with optional coordinator display fields
alter table public.bookings
  add column if not exists coordinator_name text,
  add column if not exists coordinator_phone text;

-- 3. Extend videos with content categorization, metadata, delivery status & audit columns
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
        'full_match',
        'match_highlights',
        'individual_highlights',
        'team_highlights',
        'performance_analysis',
        'match_replay',
        'other'
      ));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'videos_delivery_status_check') then
    alter table public.videos add constraint videos_delivery_status_check
      check (delivery_status in ('draft', 'published', 'revoked'));
  end if;
end $$;

drop trigger if exists videos_touch on public.videos;
create trigger videos_touch before update on public.videos
  for each row execute function public.touch_updated_at();

-- 4. Multi-customer video entitlements (links a video asset to specific authorized users/bookings)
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

-- 5. Live streams (server-controlled publication windows & multi-provider support)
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
create trigger live_streams_touch before update on public.live_streams
  for each row execute function public.touch_updated_at();

-- 6. Persistent booking-linked live notifications (extensible for future external channels)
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
create trigger live_notifications_touch before update on public.live_notifications
  for each row execute function public.touch_updated_at();

-- 7. Administrator audit trail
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

-- 8. Row-Level Security & Grants (API-only service_role writes, scoped customer reads)
alter table public.video_entitlements enable row level security;
alter table public.live_streams       enable row level security;
alter table public.live_notifications enable row level security;
alter table public.admin_audit_logs   enable row level security;

drop policy if exists "own video entitlements" on public.video_entitlements;
create policy "own video entitlements" on public.video_entitlements
  for select using (auth.uid() = user_id and revoked_at is null);

drop policy if exists "own live notifications" on public.live_notifications;
create policy "own live notifications" on public.live_notifications
  for select using (auth.uid() = user_id);

revoke all on public.video_entitlements, public.live_streams, public.live_notifications, public.admin_audit_logs
  from public, anon, authenticated;

grant select, insert, update, delete on
  public.video_entitlements,
  public.live_streams,
  public.live_notifications,
  public.admin_audit_logs
  to service_role;

-- Ensure service_role can also delete videos when revoking/removing assignments
grant delete on public.videos to service_role;

commit;
