-- Phase 2 foundation: enums, profiles, app settings, login history, audit log,
-- the is_admin() helper, sign-up/auth sync triggers, column grants and RLS.
-- See IMPLEMENTATION_PLAN.md sections 2, 4.1-4.4 and 9.

-- ---------------------------------------------------------------------------
-- Enums (section 4.1). Created together so later phases only add tables.
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('user', 'client', 'admin');
create type public.account_status as enum ('active', 'rejected', 'banned');
create type public.booking_status as enum ('unverified', 'pending', 'confirmed', 'rejected', 'cancelled', 'completed', 'no_show');
create type public.cancelled_by as enum ('client', 'admin', 'system');
create type public.location_type as enum ('google_meet', 'phone', 'in_person');
create type public.invoice_status as enum ('not_applicable', 'to_invoice', 'invoiced', 'paid');
create type public.lead_status as enum ('new', 'contacted', 'qualified', 'converted', 'archived');
create type public.lead_source as enum ('landing_apply', 'guest_booking');
create type public.exception_kind as enum ('blocked', 'extra_hours');
create type public.login_event_type as enum ('sign_in', 'sign_in_failed', 'sign_out', 'password_reset_requested', 'password_changed', 'email_changed');

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text check (char_length(full_name) <= 120),
  company text check (char_length(company) <= 160),
  phone text check (char_length(phone) <= 40),
  website text check (char_length(website) <= 300),
  timezone text not null default 'America/Chicago' check (char_length(timezone) <= 64),
  avatar_url text check (char_length(avatar_url) <= 500),
  role public.app_role not null default 'user',
  status public.account_status not null default 'active',
  status_reason text check (char_length(status_reason) <= 1000),
  became_client_at timestamptz,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_email_lower_idx on public.profiles (lower(email));
create index profiles_role_status_idx on public.profiles (role, status);

-- ---------------------------------------------------------------------------
-- is_admin(): security definer so policies stay short and never recurse.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.status = 'active'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- audit_log (append-only)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_values jsonb,
  new_values jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id);

-- ---------------------------------------------------------------------------
-- login_events (append-only). Written by server code with the service role,
-- because failed attempts have no session.
-- ---------------------------------------------------------------------------
create table public.login_events (
  id bigint generated always as identity primary key,
  profile_id uuid references public.profiles (id) on delete cascade,
  email text check (char_length(email) <= 320),
  event_type public.login_event_type not null,
  ip_address inet,
  user_agent text check (char_length(user_agent) <= 1000),
  country text check (char_length(country) <= 80),
  city text check (char_length(city) <= 120),
  created_at timestamptz not null default now()
);

create index login_events_profile_idx on public.login_events (profile_id, created_at desc);
create index login_events_created_idx on public.login_events (created_at desc);

-- ---------------------------------------------------------------------------
-- app_settings (single row)
-- ---------------------------------------------------------------------------
create table public.app_settings (
  id boolean primary key default true check (id),
  business_name text not null default 'DRVN Results',
  business_timezone text not null default 'America/Chicago',
  default_buffer_before_minutes integer not null default 0 check (default_buffer_before_minutes between 0 and 240),
  default_buffer_after_minutes integer not null default 0 check (default_buffer_after_minutes between 0 and 240),
  min_notice_hours integer not null default 24 check (min_notice_hours between 0 and 720),
  booking_window_days integer not null default 60 check (booking_window_days between 1 and 365),
  slot_interval_minutes integer not null default 30 check (slot_interval_minutes in (5, 10, 15, 20, 30, 45, 60)),
  pending_expiry_hours integer not null default 72 check (pending_expiry_hours between 1 and 720),
  unverified_expiry_minutes integer not null default 60 check (unverified_expiry_minutes between 5 and 1440),
  client_cancellation_cutoff_hours integer not null default 24 check (client_cancellation_cutoff_hours between 0 and 720),
  admin_notification_emails text[] not null default '{}',
  email_sender_name text not null default 'DRVN Results',
  email_from_address text not null default 'nate@drvnresults.com',
  email_reply_to text not null default 'dawson@drvnresults.com',
  google_calendar_id text default 'nate@drvnresults.com',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.app_settings (id) values (true);

-- Non-sensitive settings for public booking pages.
create or replace function public.get_public_settings()
returns table (
  business_name text,
  business_timezone text,
  min_notice_hours integer,
  booking_window_days integer,
  slot_interval_minutes integer,
  client_cancellation_cutoff_hours integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.business_name, s.business_timezone, s.min_notice_hours,
         s.booking_window_days, s.slot_interval_minutes, s.client_cancellation_cutoff_hours
  from public.app_settings s
  where s.id;
$$;

revoke all on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Triggers: profiles
-- ---------------------------------------------------------------------------
create or replace function public.profiles_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();

  if new.role = 'client' and old.role <> 'client' and new.became_client_at is null then
    new.became_client_at := now();
  end if;

  if old.role = 'admin' and old.status = 'active'
     and (new.role <> 'admin' or new.status <> 'active') then
    if not exists (
      select 1 from public.profiles p
      where p.role = 'admin' and p.status = 'active' and p.id <> old.id
    ) then
      raise exception 'The last active admin cannot be demoted, rejected or banned'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.profiles_before_update();

create or replace function public.profiles_audit_role_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_id, action, entity_type, entity_id, old_values, new_values, reason)
  values (
    auth.uid(),
    case
      when old.role is distinct from new.role and old.status is distinct from new.status then 'role_and_status_change'
      when old.role is distinct from new.role then 'role_change'
      else 'status_change'
    end,
    'profile',
    new.id::text,
    jsonb_build_object('role', old.role, 'status', old.status),
    jsonb_build_object('role', new.role, 'status', new.status),
    new.status_reason
  );
  return null;
end;
$$;

create trigger profiles_audit_role_status
  after update of role, status on public.profiles
  for each row
  when (old.role is distinct from new.role or old.status is distinct from new.status)
  execute function public.profiles_audit_role_status();

-- ---------------------------------------------------------------------------
-- Triggers: app_settings
-- ---------------------------------------------------------------------------
create or replace function public.app_settings_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger app_settings_before_update
  before update on public.app_settings
  for each row execute function public.app_settings_before_update();

create or replace function public.app_settings_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    auth.uid(),
    'settings_change',
    'app_settings',
    'default',
    to_jsonb(old) - 'updated_at' - 'updated_by',
    to_jsonb(new) - 'updated_at' - 'updated_by'
  );
  return null;
end;
$$;

create trigger app_settings_audit
  after update on public.app_settings
  for each row execute function public.app_settings_audit();

-- ---------------------------------------------------------------------------
-- Triggers: auth.users -> profiles
-- Roles are never read from user metadata; only name, company and timezone.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  tz text := left(meta ->> 'timezone', 64);
begin
  if tz is null or not exists (select 1 from pg_catalog.pg_timezone_names t where t.name = tz) then
    tz := 'America/Chicago';
  end if;

  insert into public.profiles (id, email, full_name, company, timezone)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(left(btrim(meta ->> 'full_name'), 120), ''),
    nullif(left(btrim(meta ->> 'company'), 160), ''),
    tz
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
     set email = coalesce(new.email, p.email),
         last_sign_in_at = new.last_sign_in_at
   where p.id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email, last_sign_in_at on auth.users
  for each row
  when (old.email is distinct from new.email or old.last_sign_in_at is distinct from new.last_sign_in_at)
  execute function public.handle_auth_user_updated();

revoke all on function public.profiles_before_update() from public, anon, authenticated;
revoke all on function public.profiles_audit_role_status() from public, anon, authenticated;
revoke all on function public.app_settings_before_update() from public, anon, authenticated;
revoke all on function public.app_settings_audit() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_auth_user_updated() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grants. Start from nothing, then add exactly what each role needs.
-- Roles and status are not in the update grant, so users cannot change them.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.app_settings, public.login_events, public.audit_log from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, company, phone, website, timezone, avatar_url) on public.profiles to authenticated;

grant select, update on public.app_settings to authenticated;
grant select on public.login_events to authenticated;
grant select on public.audit_log to authenticated;

revoke all on public.login_events, public.audit_log from service_role;
grant select, insert on public.login_events to service_role;
grant select, insert on public.audit_log to service_role;
grant all on public.profiles, public.app_settings to service_role;

-- ---------------------------------------------------------------------------
-- Row level security (section 4.4)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.login_events enable row level security;
alter table public.audit_log enable row level security;

create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles_update_own_or_admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

create policy "app_settings_select_admin" on public.app_settings
  for select to authenticated
  using ((select public.is_admin()));

create policy "app_settings_update_admin" on public.app_settings
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "login_events_select_own_or_admin" on public.login_events
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

create policy "audit_log_select_admin" on public.audit_log
  for select to authenticated
  using ((select public.is_admin()));
