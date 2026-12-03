-- Phase 4 + 5: session types, availability, bookings, booking history.
-- Bookings change only through the security definer functions below.

-- ---------------------------------------------------------------------------
-- Session types
-- ---------------------------------------------------------------------------
create table public.session_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  short_description text check (char_length(short_description) <= 300),
  description text check (char_length(description) <= 4000),
  duration_minutes integer not null check (duration_minutes between 10 and 480),
  buffer_before_minutes integer check (buffer_before_minutes between 0 and 240),
  buffer_after_minutes integer check (buffer_after_minutes between 0 and 240),
  location_type public.location_type not null default 'google_meet',
  requires_approval boolean not null default true,
  min_notice_hours integer check (min_notice_hours between 0 and 720),
  max_advance_days integer check (max_advance_days between 1 and 365),
  max_per_day integer check (max_per_day between 1 and 50),
  price_note text check (char_length(price_note) <= 200),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table public.session_type_revisions (
  id bigint generated always as identity primary key,
  session_type_id uuid not null references public.session_types (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.session_types_before_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger session_types_before_update
  before update on public.session_types
  for each row execute function public.session_types_before_update();

create or replace function public.session_types_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.session_type_revisions (session_type_id, actor_id, old_values, new_values)
  values (
    new.id,
    auth.uid(),
    case when tg_op = 'UPDATE' then to_jsonb(old) - 'updated_at' end,
    to_jsonb(new) - 'updated_at'
  );
  return null;
end;
$$;

create trigger session_types_revision
  after insert or update on public.session_types
  for each row execute function public.session_types_revision();

-- ---------------------------------------------------------------------------
-- Availability
-- ---------------------------------------------------------------------------
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  session_type_id uuid references public.session_types (id) on delete cascade,
  effective_from date,
  effective_until date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  check (effective_until is null or effective_from is null or effective_until >= effective_from)
);

create table public.availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  kind public.exception_kind not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  session_type_id uuid references public.session_types (id) on delete cascade,
  reason text check (char_length(reason) <= 300),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '366 days')
);

create or replace function public.availability_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(new.id, old.id)::text,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger availability_rules_audit
  after insert or update or delete on public.availability_rules
  for each row execute function public.availability_audit();

create trigger availability_exceptions_audit
  after insert or update or delete on public.availability_exceptions
  for each row execute function public.availability_audit();

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create or replace function public.generate_booking_reference()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  candidate text;
begin
  loop
    candidate := 'DRV-';
    for i in 1..5 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.bookings b where b.reference = candidate);
  end loop;
  return candidate;
end;
$$;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid references public.profiles (id) on delete set null,
  session_type_id uuid not null references public.session_types (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  buffer_before_minutes integer not null default 0 check (buffer_before_minutes between 0 and 240),
  buffer_after_minutes integer not null default 0 check (buffer_after_minutes between 0 and 240),
  blocked_range tstzrange not null,
  status public.booking_status not null default 'pending',
  client_note text check (char_length(client_note) <= 2000),
  rejection_reason text check (char_length(rejection_reason) <= 1000),
  cancellation_reason text check (char_length(cancellation_reason) <= 1000),
  cancelled_by public.cancelled_by,
  timezone_at_booking text check (char_length(timezone_at_booking) <= 64),
  google_event_id text,
  meet_url text check (char_length(meet_url) <= 500),
  invoice_status public.invoice_status not null default 'not_applicable',
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  rescheduled_from_id uuid references public.bookings (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint bookings_no_overlap exclude using gist (blocked_range with &&)
    where (status in ('pending', 'confirmed'))
);

create index bookings_user_id_idx on public.bookings (user_id, starts_at desc);
create index bookings_status_starts_idx on public.bookings (status, starts_at);

create or replace function public.bookings_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.reference is null then
    new.reference := public.generate_booking_reference();
  end if;
  new.blocked_range := tstzrange(
    new.starts_at - make_interval(mins => new.buffer_before_minutes),
    new.ends_at + make_interval(mins => new.buffer_after_minutes),
    '[)'
  );
  new.updated_at := now();
  return new;
end;
$$;

create trigger bookings_before_write
  before insert or update on public.bookings
  for each row execute function public.bookings_before_write();

create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  event_type text not null,
  old_status public.booking_status,
  new_status public.booking_status,
  reason text,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index booking_events_booking_idx on public.booking_events (booking_id, created_at);

create or replace function public.bookings_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.booking_events (booking_id, actor_id, event_type, new_status)
    values (new.id, auth.uid(), 'requested', new.status);
  elsif old.status is distinct from new.status then
    insert into public.booking_events (booking_id, actor_id, event_type, old_status, new_status, reason)
    values (
      new.id,
      auth.uid(),
      new.status::text,
      old.status,
      new.status,
      case new.status
        when 'rejected' then new.rejection_reason
        when 'cancelled' then new.cancellation_reason
      end
    );
  elsif old.invoice_status is distinct from new.invoice_status then
    insert into public.booking_events (booking_id, actor_id, event_type, reason, is_internal)
    values (new.id, auth.uid(), 'invoice_status', new.invoice_status::text, true);
  end if;
  return null;
end;
$$;

create trigger bookings_history
  after insert or update on public.bookings
  for each row execute function public.bookings_history();

-- ---------------------------------------------------------------------------
-- Slot checks shared by the booking functions
-- ---------------------------------------------------------------------------
create or replace function public.slot_within_availability(
  p_session_type_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  tz text;
  local_start timestamp;
  local_end timestamp;
  local_end_time time;
begin
  select s.business_timezone into tz from public.app_settings s where s.id;
  local_start := p_starts_at at time zone tz;
  local_end := p_ends_at at time zone tz;

  if local_end::date = local_start::date then
    local_end_time := local_end::time;
  elsif local_end::date = local_start::date + 1 and local_end::time = time '00:00' then
    local_end_time := time '24:00';
  else
    local_end_time := null;
  end if;

  if exists (
    select 1 from public.availability_exceptions e
    where e.kind = 'blocked'
      and (e.session_type_id is null or e.session_type_id = p_session_type_id)
      and tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) then
    return false;
  end if;

  if exists (
    select 1 from public.availability_exceptions e
    where e.kind = 'extra_hours'
      and (e.session_type_id is null or e.session_type_id = p_session_type_id)
      and e.starts_at <= p_starts_at and e.ends_at >= p_ends_at
  ) then
    return true;
  end if;

  if local_end_time is null then
    return false;
  end if;

  return exists (
    select 1 from public.availability_rules r
    where r.is_active
      and r.weekday = extract(dow from local_start)::int
      and (r.session_type_id is null or r.session_type_id = p_session_type_id)
      and (r.effective_from is null or r.effective_from <= local_start::date)
      and (r.effective_until is null or r.effective_until >= local_start::date)
      and r.start_time <= local_start::time
      and r.end_time >= local_end_time
  );
end;
$$;

-- Everything a visitor needs to compute free slots, without exposing who booked or why.
create or replace function public.get_booking_calendar(
  p_session_type_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'weekday', r.weekday,
        'start_time', to_char(r.start_time, 'HH24:MI'),
        'end_time', case when r.end_time = time '24:00' then '24:00' else to_char(r.end_time, 'HH24:MI') end,
        'effective_from', r.effective_from,
        'effective_until', r.effective_until
      ))
      from public.availability_rules r
      where r.is_active
        and (r.session_type_id is null or r.session_type_id = p_session_type_id)
    ), '[]'::jsonb),
    'exceptions', coalesce((
      select jsonb_agg(jsonb_build_object('kind', e.kind, 'starts_at', e.starts_at, 'ends_at', e.ends_at))
      from public.availability_exceptions e
      where (e.session_type_id is null or e.session_type_id = p_session_type_id)
        and e.ends_at > p_from and e.starts_at < p_to
    ), '[]'::jsonb),
    'busy', coalesce((
      select jsonb_agg(jsonb_build_object(
        'starts_at', lower(b.blocked_range),
        'ends_at', upper(b.blocked_range),
        'session_type_id', b.session_type_id,
        'local_date', ((b.starts_at at time zone s.business_timezone)::date)
      ))
      from public.bookings b
      cross join public.app_settings s
      where s.id
        and b.status in ('pending', 'confirmed')
        and upper(b.blocked_range) > p_from - interval '1 day'
        and lower(b.blocked_range) < p_to + interval '1 day'
    ), '[]'::jsonb)
  )
  where p_to > p_from and p_to - p_from <= interval '400 days';
$$;

-- ---------------------------------------------------------------------------
-- Booking functions
-- ---------------------------------------------------------------------------
create or replace function public.request_booking(
  p_session_type_id uuid,
  p_starts_at timestamptz,
  p_note text default null,
  p_timezone text default null
)
returns table (id uuid, reference text)
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  st public.session_types%rowtype;
  s public.app_settings%rowtype;
  v_ends timestamptz;
  v_tz text;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
  v_id uuid;
  v_ref text;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles p where p.id = uid and p.status = 'active') then
    raise exception 'account_not_active' using errcode = 'P0001';
  end if;

  select * into st from public.session_types t
  where t.id = p_session_type_id and t.is_active and t.archived_at is null;
  if not found then
    raise exception 'session_unavailable' using errcode = 'P0001';
  end if;

  select * into s from public.app_settings where app_settings.id;
  v_ends := p_starts_at + make_interval(mins => st.duration_minutes);

  if p_starts_at < now() + make_interval(hours => coalesce(st.min_notice_hours, s.min_notice_hours)) then
    raise exception 'too_soon' using errcode = 'P0001';
  end if;

  if p_starts_at > now() + make_interval(days => coalesce(st.max_advance_days, s.booking_window_days)) then
    raise exception 'too_far' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.bookings b
    where b.user_id = uid and b.status = 'pending' and b.starts_at > now()
  ) >= 3 then
    raise exception 'too_many_pending' using errcode = 'P0001';
  end if;

  if not public.slot_within_availability(st.id, p_starts_at, v_ends) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  if st.max_per_day is not null and (
    select count(*) from public.bookings b
    where b.session_type_id = st.id
      and b.status in ('pending', 'confirmed')
      and (b.starts_at at time zone s.business_timezone)::date = (p_starts_at at time zone s.business_timezone)::date
  ) >= st.max_per_day then
    raise exception 'day_full' using errcode = 'P0001';
  end if;

  v_tz := left(p_timezone, 64);
  if v_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names t where t.name = v_tz) then
    v_tz := null;
  end if;

  begin
    insert into public.bookings (
      user_id, session_type_id, starts_at, ends_at,
      buffer_before_minutes, buffer_after_minutes,
      status, client_note, timezone_at_booking
    )
    values (
      uid, st.id, p_starts_at, v_ends,
      coalesce(st.buffer_before_minutes, s.default_buffer_before_minutes),
      coalesce(st.buffer_after_minutes, s.default_buffer_after_minutes),
      'pending', v_note, v_tz
    )
    returning bookings.id, bookings.reference into v_id, v_ref;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
  end;

  return query select v_id, v_ref;
end;
$$;

create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b public.bookings%rowtype;
  admin boolean := public.is_admin();
  cutoff integer;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 1000), '');
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into b from public.bookings where bookings.id = p_booking_id for update;
  if not found or (not admin and b.user_id is distinct from uid) then
    raise exception 'booking_not_found' using errcode = 'P0001';
  end if;

  if b.status not in ('pending', 'confirmed') then
    raise exception 'booking_not_cancellable' using errcode = 'P0001';
  end if;

  if not admin and b.status = 'confirmed' then
    select s.client_cancellation_cutoff_hours into cutoff from public.app_settings s where s.id;
    if b.starts_at < now() + make_interval(hours => cutoff) then
      raise exception 'too_late_to_cancel' using errcode = 'P0001';
    end if;
  end if;

  update public.bookings
     set status = 'cancelled',
         cancellation_reason = v_reason,
         cancelled_by = case when admin and b.user_id is distinct from uid then 'admin' else 'client' end::public.cancelled_by
   where bookings.id = b.id;
end;
$$;

create or replace function public.approve_booking(p_booking_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  b public.bookings%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;

  select * into b from public.bookings where bookings.id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found' using errcode = 'P0001';
  end if;
  if b.status <> 'pending' then
    raise exception 'booking_not_pending' using errcode = 'P0001';
  end if;
  if b.starts_at <= now() then
    raise exception 'booking_in_past' using errcode = 'P0001';
  end if;

  update public.bookings
     set status = 'confirmed', approved_by = auth.uid(), approved_at = now()
   where bookings.id = b.id;

  if b.user_id is not null then
    update public.profiles p
       set role = 'client'
     where p.id = b.user_id and p.role = 'user';
  end if;
end;
$$;

create or replace function public.reject_booking(p_booking_id uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  b public.bookings%rowtype;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 1000), '');
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;
  if v_reason is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  select * into b from public.bookings where bookings.id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found' using errcode = 'P0001';
  end if;
  if b.status <> 'pending' then
    raise exception 'booking_not_pending' using errcode = 'P0001';
  end if;

  update public.bookings
     set status = 'rejected', rejection_reason = v_reason
   where bookings.id = b.id;
end;
$$;

create or replace function public.set_booking_outcome(p_booking_id uuid, p_status public.booking_status)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  b public.bookings%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;
  if p_status not in ('completed', 'no_show') then
    raise exception 'invalid_outcome' using errcode = 'P0001';
  end if;

  select * into b from public.bookings where bookings.id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found' using errcode = 'P0001';
  end if;
  if b.status <> 'confirmed' or b.starts_at > now() then
    raise exception 'booking_not_finished' using errcode = 'P0001';
  end if;

  update public.bookings set status = p_status where bookings.id = b.id;
end;
$$;

create or replace function public.expire_pending_bookings()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  expiry integer;
  affected integer;
begin
  select s.pending_expiry_hours into expiry from public.app_settings s where s.id;

  update public.bookings b
     set status = 'rejected', rejection_reason = 'Expired before it was reviewed'
   where b.status = 'pending'
     and (b.created_at < now() - make_interval(hours => expiry) or b.starts_at <= now());
  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.session_types, public.session_type_revisions, public.availability_rules,
  public.availability_exceptions, public.bookings, public.booking_events from anon, authenticated;

grant select on public.session_types to anon, authenticated;
grant insert, update on public.session_types to authenticated;
grant select on public.session_type_revisions to authenticated;
grant select, insert, update, delete on public.availability_rules, public.availability_exceptions to authenticated;
grant select on public.bookings to authenticated;
grant update (invoice_status) on public.bookings to authenticated;
grant select on public.booking_events to authenticated;

grant all on public.session_types, public.availability_rules, public.availability_exceptions, public.bookings to service_role;
grant select, insert on public.session_type_revisions, public.booking_events to service_role;

revoke all on function public.session_types_before_update() from public, anon, authenticated;
revoke all on function public.session_types_revision() from public, anon, authenticated;
revoke all on function public.availability_audit() from public, anon, authenticated;
revoke all on function public.generate_booking_reference() from public, anon, authenticated;
revoke all on function public.bookings_before_write() from public, anon, authenticated;
revoke all on function public.bookings_history() from public, anon, authenticated;
revoke all on function public.slot_within_availability(uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.expire_pending_bookings() from public, anon, authenticated;
grant execute on function public.expire_pending_bookings() to service_role;

revoke all on function public.get_booking_calendar(uuid, timestamptz, timestamptz) from public;
grant execute on function public.get_booking_calendar(uuid, timestamptz, timestamptz) to anon, authenticated, service_role;

revoke all on function public.request_booking(uuid, timestamptz, text, text) from public, anon;
revoke all on function public.cancel_booking(uuid, text) from public, anon;
revoke all on function public.approve_booking(uuid) from public, anon;
revoke all on function public.reject_booking(uuid, text) from public, anon;
revoke all on function public.set_booking_outcome(uuid, public.booking_status) from public, anon;
grant execute on function public.request_booking(uuid, timestamptz, text, text) to authenticated;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
grant execute on function public.approve_booking(uuid) to authenticated;
grant execute on function public.reject_booking(uuid, text) to authenticated;
grant execute on function public.set_booking_outcome(uuid, public.booking_status) to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.session_types enable row level security;
alter table public.session_type_revisions enable row level security;
alter table public.availability_rules enable row level security;
alter table public.availability_exceptions enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_events enable row level security;

create policy "session_types_select_public" on public.session_types
  for select to anon, authenticated
  using ((is_active and archived_at is null) or (select public.is_admin()));
create policy "session_types_insert_admin" on public.session_types
  for insert to authenticated with check ((select public.is_admin()));
create policy "session_types_update_admin" on public.session_types
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "session_type_revisions_select_admin" on public.session_type_revisions
  for select to authenticated using ((select public.is_admin()));

create policy "availability_rules_admin" on public.availability_rules
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "availability_exceptions_admin" on public.availability_exceptions
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "bookings_select_own_or_admin" on public.bookings
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "bookings_update_invoice_admin" on public.bookings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "booking_events_select_own_or_admin" on public.booking_events
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      not is_internal
      and exists (
        select 1 from public.bookings b
        where b.id = booking_events.booking_id and b.user_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Starting data: one session type and weekday hours, editable in /admin.
-- ---------------------------------------------------------------------------
insert into public.session_types (slug, name, short_description, description, duration_minutes, price_note, sort_order)
values (
  'strategy-call',
  'Strategy Call',
  'A focused call to review your business, goals and the fastest path to results.',
  'We look at where your business is today, where you want it to be, and whether DRVN Results is the right fit. You leave with clear next steps either way.',
  30,
  'Free, no obligation',
  0
)
on conflict (slug) do nothing;

insert into public.availability_rules (weekday, start_time, end_time)
select d, time '09:00', time '17:00'
from generate_series(1, 5) as d
where not exists (select 1 from public.availability_rules);
