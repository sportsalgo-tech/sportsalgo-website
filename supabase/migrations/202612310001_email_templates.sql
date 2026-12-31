-- Additive migration: admin-editable transactional email template overrides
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
grant select, insert, update, delete on table public.email_templates to service_role;
