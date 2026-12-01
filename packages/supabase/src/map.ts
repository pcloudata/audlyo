import type { SessionStatus, UpcomingSession } from "@audlyo/shared";

/** Row shape from public.sessions (subset used by the adapter). */
export interface SessionRow {
  id: string;
  slug: string | null;
  title: string;
  abstract: string;
  category: string;
  status: SessionStatus;
  starts_at: string;
  duration_min: number;
  host_id: string | null;
  host_name: string;
  host_role: string;
  host_email: string | null;
  speakers_count: number;
  livekit_room_name: string | null;
  created_by_path: string;
  approved_at: string | null;
  created_at?: string;
}

function startOfUtcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Map a DB session row into the Studio UpcomingSession view model. */
export function sessionRowToUpcoming(
  row: SessionRow,
  reminded = false,
): UpcomingSession {
  const starts = new Date(row.starts_at);
  const now = new Date();
  const dayOffset = Math.round(
    (startOfUtcDay(starts) - startOfUtcDay(now)) / 86_400_000,
  );
  let dayLabel = "Today";
  if (dayOffset === 1) dayLabel = "Tomorrow";
  else if (dayOffset > 1) dayLabel = `In ${dayOffset}d`;
  else if (dayOffset < 0) dayLabel = dayOffset === -1 ? "Yesterday" : `${-dayOffset}d ago`;

  return {
    id: row.id,
    utcHour: starts.getUTCHours(),
    utcMinute: starts.getUTCMinutes(),
    dayOffset,
    dayLabel,
    durationMin: row.duration_min,
    category: row.category,
    title: row.title,
    abstract: row.abstract,
    hostName: row.host_name,
    hostRole: row.host_role,
    speakersCount: row.speakers_count,
    reminded,
    status: row.status,
    remindEmail: row.host_email ?? undefined,
  };
}

/** Build starts_at ISO from propose form (utcHour today/tomorrow heuristic). */
export function proposeStartsAt(utcHour: number, dayOffset = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(Math.max(0, Math.min(23, Math.floor(utcHour))), 0, 0, 0);
  if (d.getTime() < Date.now() - 60_000) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString();
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `${base || "session"}-${Date.now().toString(36)}`;
}
