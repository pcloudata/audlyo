-- Optional minimal seed: one core host + one upcoming sample session.
-- Safe to re-run: uses fixed UUIDs and ON CONFLICT.

insert into public.hosts (
  id,
  email,
  display_name,
  role,
  title
) values (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'core@audlyo.example',
  'Audlyo Core Desk',
  'core_host',
  'Core Session Host'
)
on conflict (email) do update set
  display_name = excluded.display_name,
  role = excluded.role,
  title = excluded.title;

insert into public.sessions (
  id,
  slug,
  title,
  abstract,
  category,
  status,
  starts_at,
  duration_min,
  host_id,
  host_name,
  host_role,
  host_email,
  speakers_count,
  livekit_room_name,
  created_by_path,
  approved_at,
  approved_by
) values (
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'core-welcome-calendar',
  'Audlyo Core Welcome: How the Manual Calendar Works',
  'Core hosts publish the schedule directly. Community proposals stay pending_review until a core host approves.',
  'Realtime Web',
  'upcoming',
  (date_trunc('day', now() at time zone 'utc') + interval '1 day' + interval '16 hours')
    at time zone 'utc',
  30,
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'Audlyo Core Desk',
  'Core Session Host',
  'core@audlyo.example',
  1,
  'core-welcome-calendar',
  'core_host',
  now(),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
)
on conflict (id) do nothing;
