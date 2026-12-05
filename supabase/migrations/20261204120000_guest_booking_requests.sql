-- Guest booking requests: visitors can request a time without an account.
-- Guest contact details live on the booking itself; user_id stays null.

alter table public.bookings
  add column guest_name text check (char_length(guest_name) between 1 and 120),
  add column guest_email text check (char_length(guest_email) between 3 and 254),
  add column guest_company text check (char_length(guest_company) <= 160),
  add column intake jsonb check (
    intake is null or (jsonb_typeof(intake) = 'object' and pg_column_size(intake) <= 12000)
  );

create index bookings_guest_email_pending_idx
  on public.bookings (guest_email)
  where guest_email is not null and status = 'pending';

-- Only the server (service role) calls this, after validating input and the spam trap.
create or replace function public.request_guest_booking(
  p_session_type_id uuid,
  p_starts_at timestamptz,
  p_name text,
  p_email text,
  p_company text default null,
  p_note text default null,
  p_timezone text default null,
  p_intake jsonb default null
)
returns table (id uuid, reference text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  st public.session_types%rowtype;
  s public.app_settings%rowtype;
  v_ends timestamptz;
  v_tz text;
  v_name text := nullif(left(btrim(coalesce(p_name, '')), 120), '');
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_company text := nullif(left(btrim(coalesce(p_company, '')), 160), '');
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
  v_intake jsonb := case when jsonb_typeof(p_intake) = 'object' and p_intake <> '{}'::jsonb then p_intake end;
  v_id uuid;
  v_ref text;
begin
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
    where b.guest_email = v_email and b.status = 'pending' and b.starts_at > now()
  ) >= 2 then
    raise exception 'guest_too_many_pending' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.bookings b
    where b.user_id is null and b.guest_email is not null and b.status = 'pending' and b.starts_at > now()
  ) >= 20 then
    raise exception 'guest_requests_full' using errcode = 'P0001';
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
      status, client_note, timezone_at_booking,
      guest_name, guest_email, guest_company, intake
    )
    values (
      null, st.id, p_starts_at, v_ends,
      coalesce(st.buffer_before_minutes, s.default_buffer_before_minutes),
      coalesce(st.buffer_after_minutes, s.default_buffer_after_minutes),
      'pending', v_note, v_tz,
      v_name, v_email, v_company, v_intake
    )
    returning bookings.id, bookings.reference into v_id, v_ref;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
  end;

  return query select v_id, v_ref;
end;
$$;

revoke all on function public.request_guest_booking(uuid, timestamptz, text, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.request_guest_booking(uuid, timestamptz, text, text, text, text, text, jsonb)
  to service_role;
