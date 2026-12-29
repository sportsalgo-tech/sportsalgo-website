-- SportsAlgo Admin PWA — VAPID Web Push Subscriptions & Transactional Outbox
-- Additive, idempotent migration. Do not apply automatically without review.

begin;

-- 1. Administrator Web Push device subscriptions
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

-- 2. Transactional Outbox: Notification Events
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

-- 3. Per-Device Delivery Tracking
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

-- 4. Atomic Transactional Outbox Trigger on New Customer Bookings
create or replace function public.enqueue_booking_created_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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

-- 5. Concurrency-Safe Event Claiming RPC (SKIP LOCKED + Lease + Claim Token)
create or replace function public.claim_due_notification_events(
  p_limit integer default 10,
  p_lease_seconds integer default 60
)
returns setof public.notification_events
language plpgsql
security definer
set search_path = ''
as $$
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

-- 6. Row-Level Security & Least-Privilege Grants (service_role only)
alter table public.admin_push_subscriptions enable row level security;
alter table public.notification_events      enable row level security;
alter table public.notification_deliveries  enable row level security;

revoke all on
  public.admin_push_subscriptions,
  public.notification_events,
  public.notification_deliveries
  from public, anon, authenticated;

grant select, insert, update, delete on
  public.admin_push_subscriptions,
  public.notification_events,
  public.notification_deliveries
  to service_role;

revoke all on function
  public.enqueue_booking_created_notification(),
  public.claim_due_notification_events(integer, integer)
  from public, anon, authenticated;

grant execute on
  function public.claim_due_notification_events(integer, integer)
  to service_role;

commit;
