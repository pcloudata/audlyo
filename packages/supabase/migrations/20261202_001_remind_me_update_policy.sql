-- Upsert on remind_me needs UPDATE under RLS (re-remind / idempotent set).
create policy remind_me_public_update on public.remind_me
  for update
  using (true)
  with check (true);

comment on policy remind_me_public_update on public.remind_me is
  'Allow idempotent Remind Me upserts (session_id, email) from anon/server.';
