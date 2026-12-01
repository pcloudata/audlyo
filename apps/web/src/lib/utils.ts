import type { TimezoneMode, UpcomingSession } from "@audlyo/shared";

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Format upcoming slot; LOCAL maps UTC → America/Chicago (UTC−6) like the mock. */
export function formatScheduleTime(
  item: Pick<UpcomingSession, "utcHour" | "utcMinute">,
  mode: TimezoneMode,
): string {
  if (mode === "UTC") {
    const hh = String(item.utcHour).padStart(2, "0");
    const mm = String(item.utcMinute).padStart(2, "0");
    return `${hh}:${mm} UTC`;
  }
  let localHour = item.utcHour - 6;
  if (localHour < 0) localHour += 24;
  const ampm = localHour >= 12 ? "PM" : "AM";
  const h12 = localHour % 12 === 0 ? 12 : localHour % 12;
  const mm = String(item.utcMinute).padStart(2, "0");
  return `${h12}:${mm} ${ampm} CST`;
}

export function formatTranscriptEntryTime(
  utcTimeStr: string,
  mode: TimezoneMode,
): string {
  if (mode === "UTC") return `${utcTimeStr} UTC`;
  const [hh, mm, ss] = utcTimeStr.split(":").map(Number);
  const localH = (hh - 6 + 24) % 24;
  const ampm = localH >= 12 ? "PM" : "AM";
  const h12 = localH % 12 === 0 ? 12 : localH % 12;
  return `${h12}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")} ${ampm}`;
}

export function cloneRooms<T>(value: T): T {
  return structuredClone(value);
}
