-- anon cannot execute is_admin(), so the public policy must not call it.
drop policy if exists "session_types_select_public" on public.session_types;

create policy "session_types_select_anon" on public.session_types
  for select to anon
  using (is_active and archived_at is null);

create policy "session_types_select_authenticated" on public.session_types
  for select to authenticated
  using ((is_active and archived_at is null) or (select public.is_admin()));
