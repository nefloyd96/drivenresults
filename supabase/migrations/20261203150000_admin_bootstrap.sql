-- First admins (plan section 2.1): nate@ and dawson@drvnresults.com.
-- Neither account exists yet, so the addresses wait in a private list and are
-- promoted the moment the account's email is confirmed. Confirmation proves
-- inbox ownership, so typing the address at sign-up is not enough.
-- This relies on Supabase email confirmation staying on (mailer_autoconfirm off).

create table public.admin_bootstrap_emails (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  created_at timestamptz not null default now()
);

alter table public.admin_bootstrap_emails enable row level security;
revoke all on public.admin_bootstrap_emails from public, anon, authenticated;
grant select, insert, delete on public.admin_bootstrap_emails to service_role;

insert into public.admin_bootstrap_emails (email)
values ('nate@drvnresults.com'), ('dawson@drvnresults.com')
on conflict (email) do nothing;

-- Promotes a confirmed account whose email is on the list, then removes the
-- address so the grant happens once. The profile audit trigger logs the change.
create or replace function public.apply_admin_bootstrap(p_user_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email = '' or not exists (
    select 1 from public.admin_bootstrap_emails b where b.email = v_email
  ) then
    return;
  end if;

  update public.profiles p
     set role = 'admin'
   where p.id = p_user_id
     and p.role <> 'admin';

  if exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin') then
    delete from public.admin_bootstrap_emails b where b.email = v_email;
  end if;
end;
$$;

create or replace function public.handle_auth_user_confirmed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    perform public.apply_admin_bootstrap(new.id, new.email);
  end if;
  return new;
end;
$$;

-- Named to sort after on_auth_user_created so the profile row exists first.
create trigger on_auth_user_email_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.handle_auth_user_confirmed();

revoke all on function public.apply_admin_bootstrap(uuid, text) from public, anon, authenticated;
revoke all on function public.handle_auth_user_confirmed() from public, anon, authenticated;

-- Promote any listed account that is already confirmed.
select public.apply_admin_bootstrap(u.id, u.email)
from auth.users u
where u.email_confirmed_at is not null
  and lower(u.email) in (select b.email from public.admin_bootstrap_emails b);
