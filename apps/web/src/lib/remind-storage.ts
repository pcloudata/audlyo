/** Browser persistence for Remind Me email + local reminded ids (durable UI). */

const EMAIL_KEY = "audlyo.remindEmail";
const IDS_KEY = "audlyo.remindedIds";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function readRemindEmail(): string {
  if (!canUseStorage()) return "";
  try {
    return (localStorage.getItem(EMAIL_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function writeRemindEmail(email: string): void {
  if (!canUseStorage()) return;
  const trimmed = email.trim();
  try {
    if (trimmed) localStorage.setItem(EMAIL_KEY, trimmed);
    else localStorage.removeItem(EMAIL_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}

export function readRemindedIds(): Set<string> {
  if (!canUseStorage()) return new Set();
  try {
    const raw = localStorage.getItem(IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}

export function writeRemindedIds(ids: Set<string>): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(IDS_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

export function markRemindedLocal(sessionId: string, reminded: boolean): void {
  const ids = readRemindedIds();
  if (reminded) ids.add(sessionId);
  else ids.delete(sessionId);
  writeRemindedIds(ids);
}

/** Merge server reminded flags with local cache so UI survives refresh. */
export function mergeRemindedFlags<T extends { id: string; reminded: boolean }>(
  rows: T[],
): T[] {
  const local = readRemindedIds();
  if (local.size === 0) return rows;
  return rows.map((row) =>
    local.has(row.id) ? { ...row, reminded: true } : row,
  );
}
