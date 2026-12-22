-- SAVE BOX Smart Automated Vaccination Enclosure
-- Supabase Schema for Risk & Alert Storage with Auto-Wipe at 100 Records
-- Run this script once in your Supabase Dashboard -> SQL Editor.

create table if not exists public.savebox_alerts (
  id text primary key,
  device_id text not null default 'BOX-VACCINATION-01',
  fault_key text not null,
  severity text not null check (severity in ('CRITICAL', 'WARNING', 'INFO')),
  title text not null,
  message text not null,
  event_timestamp bigint not null,
  acknowledged boolean not null default false,
  acknowledged_at bigint null,
  is_simulated boolean not null default false,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_savebox_alerts_event_timestamp
  on public.savebox_alerts (event_timestamp desc);

-- Enable Row Level Security (server accesses this table using SUPABASE_SERVICE_ROLE_KEY)
alter table public.savebox_alerts enable row level security;

-- Ensure Supabase's service_role has explicit CRUD access on the table
grant select, insert, update, delete on table public.savebox_alerts to service_role;

-- Database-level safeguard: whenever 100 or more rows exist, delete everything.
create or replace function public.savebox_alerts_wipe_at_100()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total_rows integer;
begin
  select count(*) into total_rows from public.savebox_alerts;
  if total_rows >= 100 then
    delete from public.savebox_alerts;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_savebox_alerts_wipe_at_100 on public.savebox_alerts;

create trigger trg_savebox_alerts_wipe_at_100
after insert on public.savebox_alerts
for each statement
execute function public.savebox_alerts_wipe_at_100();
