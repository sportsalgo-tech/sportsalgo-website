-- Additive migration: admin-editable global package pricing settings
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
