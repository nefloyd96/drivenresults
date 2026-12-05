-- Guest requests start unverified and hold no slot until the guest confirms
-- through the link emailed to them. Only a SHA-256 hash of the link token is stored.

alter table public.bookings
  add column guest_verify_token_hash text check (guest_verify_token_hash ~ '^[0-9a-f]{64}$'),
  add column guest_verify_expires_at timestamptz,
  add column guest_verified_at timestamptz;

create unique index bookings_guest_verify_token_idx
  on public.bookings (guest_verify_token_hash)
  where guest_verify_token_hash is not null;

drop index if exists public.bookings_guest_email_pending_idx;
create index bookings_guest_email_open_idx
  on public.bookings (guest_email)
  where guest_email is not null and status in ('unverified', 'pending');

drop function if exists public.request_guest_booking(uuid, timestamptz, text, text, text, text, text, jsonb);

-- Only the server (service role) calls this, after validating input and the spam trap.
create function public.request_guest_booking(
  p_session_type_id uuid,
  p_starts_at timestamptz,
  p_name text,
  p_email text,
  p_token_hash text,
  p_company text default null,
  p_note text default null,
  p_timezone text default null,
  p_intake jsonb default null
)
returns table (id uuid, reference text, verify_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  st public.session_types%rowtype;
  s public.app_settings%rowtype;
  v_ends timestamptz;
  v_before integer;
  v_after integer;
  v_tz text;
  v_name text := nullif(left(btrim(coalesce(p_name, '')), 120), '');
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_company text := nullif(left(btrim(coalesce(p_company, '')), 160), '');
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
  v_intake jsonb := case when jsonb_typeof(p_intake) = 'object' and p_intake <> '{}'::jsonb then p_intake end;
  v_expires timestamptz;
  v_id uuid;
  v_ref text;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_token' using errcode = 'P0001';
  end if;

  if v_name is null then
    raise exception 'name_required' using errcode = 'P0001';
  end if;

  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email' using errcode = 'P0001';
  end if;

  select * into st from public.session_types t
  where t.id = p_session_type_id and t.is_active and t.archived_at is null;
  if not found then
    raise exception 'session_unavailable' using errcode = 'P0001';
  end if;

  select * into s from public.app_settings where app_settings.id;
  v_ends := p_starts_at + make_interval(mins => st.duration_minutes);
  v_before := coalesce(st.buffer_before_minutes, s.default_buffer_before_minutes);
  v_after := coalesce(st.buffer_after_minutes, s.default_buffer_after_minutes);

  if p_starts_at < now() + make_interval(hours => coalesce(st.min_notice_hours, s.min_notice_hours)) then
    raise exception 'too_soon' using errcode = 'P0001';
  end if;

  if p_starts_at > now() + make_interval(days => coalesce(st.max_advance_days, s.booking_window_days)) then
    raise exception 'too_far' using errcode = 'P0001';
  end if;

  -- Serialize guest requests so the caps below can't be raced past.
  perform pg_advisory_xact_lock(hashtext('request_guest_booking'));

  if (
    select count(*) from public.bookings b
    where b.guest_email = v_email
      and b.starts_at > now()
      and (b.status = 'pending' or (b.status = 'unverified' and b.guest_verify_expires_at > now()))
  ) >= 2 then
    raise exception 'guest_too_many_pending' using errcode = 'P0001';
  end if;

  -- Each request sends an email to an unconfirmed address, so cap how many go out per hour.
  if (
    select count(*) from public.bookings b
    where b.status = 'unverified' and b.created_at > now() - interval '1 hour'
  ) >= 30 then
    raise exception 'guest_requests_full' using errcode = 'P0001';
  end if;

  if not public.slot_within_availability(st.id, p_starts_at, v_ends) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.status in ('pending', 'confirmed')
      and b.blocked_range && tstzrange(
        p_starts_at - make_interval(mins => v_before),
        v_ends + make_interval(mins => v_after),
        '[)'
      )
  ) then
    raise exception 'slot_taken' using errcode = 'P0001';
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

  v_expires := now() + make_interval(mins => s.unverified_expiry_minutes);

  insert into public.bookings (
    user_id, session_type_id, starts_at, ends_at,
    buffer_before_minutes, buffer_after_minutes,
    status, client_note, timezone_at_booking,
    guest_name, guest_email, guest_company, intake,
    guest_verify_token_hash, guest_verify_expires_at
  )
  values (
    null, st.id, p_starts_at, v_ends,
    v_before, v_after,
    'unverified', v_note, v_tz,
    v_name, v_email, v_company, v_intake,
    p_token_hash, v_expires
  )
  returning bookings.id, bookings.reference into v_id, v_ref;

  return query select v_id, v_ref, v_expires;
end;
$$;

-- Turns an unverified guest request into a pending one. Clicking the link twice is harmless:
-- an already-confirmed request returns its current status with newly_verified = false.
create function public.verify_guest_booking(p_token_hash text)
returns table (id uuid, reference text, status public.booking_status, newly_verified boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings%rowtype;
  st public.session_types%rowtype;
  s public.app_settings%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'link_invalid' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('request_guest_booking'));

  select * into b from public.bookings x where x.guest_verify_token_hash = p_token_hash for update;
  if not found then
    raise exception 'link_invalid' using errcode = 'P0001';
  end if;

  if b.status <> 'unverified' then
    return query select b.id, b.reference, b.status, false;
    return;
  end if;

  if b.guest_verify_expires_at <= now() then
    raise exception 'link_expired' using errcode = 'P0001';
  end if;

  select * into st from public.session_types t
  where t.id = b.session_type_id and t.is_active and t.archived_at is null;
  if not found then
    raise exception 'session_unavailable' using errcode = 'P0001';
  end if;

  select * into s from public.app_settings where app_settings.id;

  if b.starts_at < now() + make_interval(hours => coalesce(st.min_notice_hours, s.min_notice_hours)) then
    raise exception 'too_soon' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.bookings x
    where x.guest_email = b.guest_email and x.status = 'pending' and x.starts_at > now()
  ) >= 2 then
    raise exception 'guest_too_many_pending' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.bookings x
    where x.user_id is null and x.guest_email is not null and x.status = 'pending' and x.starts_at > now()
  ) >= 20 then
    raise exception 'guest_requests_full' using errcode = 'P0001';
  end if;

  if st.max_per_day is not null and (
    select count(*) from public.bookings x
    where x.session_type_id = st.id
      and x.status in ('pending', 'confirmed')
      and (x.starts_at at time zone s.business_timezone)::date = (b.starts_at at time zone s.business_timezone)::date
  ) >= st.max_per_day then
    raise exception 'day_full' using errcode = 'P0001';
  end if;

  begin
    update public.bookings x
       set status = 'pending', guest_verified_at = now()
     where x.id = b.id;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
  end;

  return query select b.id, b.reference, 'pending'::public.booking_status, true;
end;
$$;

-- Also removes guest requests whose email was never confirmed. They are kept a day past
-- expiry so a late click shows "link expired" rather than "link not found".
create or replace function public.expire_pending_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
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

  delete from public.bookings b
   where b.status = 'unverified'
     and (b.guest_verify_expires_at < now() - interval '1 day' or b.starts_at <= now());

  return affected;
end;
$$;

revoke all on function public.request_guest_booking(uuid, timestamptz, text, text, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.request_guest_booking(uuid, timestamptz, text, text, text, text, text, text, jsonb)
  to service_role;

revoke all on function public.verify_guest_booking(text) from public, anon, authenticated;
grant execute on function public.verify_guest_booking(text) to service_role;
