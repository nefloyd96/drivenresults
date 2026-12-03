-- Every email the app sends, so admins can check whether a message went out.
create table public.notification_log (
  id bigint generated always as identity primary key,
  template text not null check (char_length(template) <= 80),
  recipient text not null check (char_length(recipient) <= 320),
  booking_id uuid references public.bookings (id) on delete set null,
  provider_message_id text,
  status text not null check (status in ('sent', 'failed')),
  error text check (char_length(error) <= 2000),
  created_at timestamptz not null default now()
);

create index notification_log_booking_idx on public.notification_log (booking_id, created_at desc);
create index notification_log_created_idx on public.notification_log (created_at desc);

revoke all on public.notification_log from anon, authenticated;
grant select on public.notification_log to authenticated;
revoke all on public.notification_log from service_role;
grant select, insert on public.notification_log to service_role;

alter table public.notification_log enable row level security;

create policy "notification_log_select_admin" on public.notification_log
  for select to authenticated using ((select public.is_admin()));
