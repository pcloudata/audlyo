# Supabase migrations

Apply in order against a Supabase project (SQL editor or CLI):

1. `20261130_001_sessions_calendar.sql` — schema + RLS
2. `20261130_002_seed_core_host.sql` — optional minimal core-host sample (safe to skip)

No secrets live here. Point `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` at your project in `apps/web/.env.local` after applying.
