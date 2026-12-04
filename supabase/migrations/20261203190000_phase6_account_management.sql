-- Phase 6: admins reject, ban, restore and change roles (plan section 2.2).
-- Status and role are not in the profiles update grant, so these security
-- definer functions are the only way to change them from the app.

-- The audit trigger now prefers a reason set for the current transaction, so
-- role changes and restores (which clear status_reason) still log why.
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
    coalesce(nullif(current_setting('app.audit_reason', true), ''), new.status_reason)
  );
  return null;
end;
$$;

-- Returns how many bookings the change rejected or cancelled.
create or replace function public.set_account_status(
  p_profile_id uuid,
  p_status public.account_status,
  p_reason text
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles%rowtype;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 1000), '');
  affected integer := 0;
  n integer;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;
  if p_profile_id = uid then
    raise exception 'cannot_change_self' using errcode = 'P0001';
  end if;
  if v_reason is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  select * into p from public.profiles where profiles.id = p_profile_id for update;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0001';
  end if;
  if p.status = p_status then
    raise exception 'status_unchanged' using errcode = 'P0001';
  end if;

  perform set_config('app.audit_reason', v_reason, true);

  update public.profiles
     set status = p_status,
         status_reason = case when p_status = 'active' then null else v_reason end
   where profiles.id = p.id;

  -- Booking reasons are shown to the person, so they stay generic; the admin's
  -- own reason lives on the profile and in the audit log.
  if p_status = 'rejected' then
    update public.bookings b
       set status = 'rejected', rejection_reason = 'We are not able to take this request.'
     where b.user_id = p.id and b.status = 'pending';
    get diagnostics affected = row_count;
  elsif p_status = 'banned' then
    update public.bookings b
       set status = 'cancelled', cancellation_reason = 'Cancelled by DRVN Results.', cancelled_by = 'admin'
     where b.user_id = p.id
       and (b.status = 'pending' or (b.status = 'confirmed' and b.starts_at > now()));
    get diagnostics n = row_count;
    affected := n;
  end if;

  return affected;
end;
$$;

create or replace function public.set_profile_role(
  p_profile_id uuid,
  p_role public.app_role,
  p_reason text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles%rowtype;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 1000), '');
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;
  if p_profile_id = uid then
    raise exception 'cannot_change_self' using errcode = 'P0001';
  end if;
  if v_reason is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  select * into p from public.profiles where profiles.id = p_profile_id for update;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0001';
  end if;
  if p.role = p_role then
    raise exception 'role_unchanged' using errcode = 'P0001';
  end if;

  perform set_config('app.audit_reason', v_reason, true);
  update public.profiles set role = p_role where profiles.id = p.id;
end;
$$;

revoke all on function public.set_account_status(uuid, public.account_status, text) from public, anon;
revoke all on function public.set_profile_role(uuid, public.app_role, text) from public, anon;
grant execute on function public.set_account_status(uuid, public.account_status, text) to authenticated;
grant execute on function public.set_profile_role(uuid, public.app_role, text) to authenticated;
