import type {
  ApproveSessionInput,
  CoreHostCreateSessionInput,
  ProposeSessionInput,
  ReminderInput,
  UpcomingSession,
} from "@audlyo/shared";

export type SessionsMode = "mock" | "supabase";

export async function fetchSupabaseStatus(): Promise<{
  mode: SessionsMode;
  configured: boolean;
  adminConfigured: boolean;
}> {
  const res = await fetch("/api/supabase/status");
  if (!res.ok) return { mode: "mock", configured: false, adminConfigured: false };
  const data = (await res.json()) as {
    mode?: SessionsMode;
    configured?: boolean;
    adminConfigured?: boolean;
  };
  return {
    mode: data.mode === "supabase" ? "supabase" : "mock",
    configured: Boolean(data.configured),
    adminConfigured: Boolean(data.adminConfigured),
  };
}

export async function fetchDiscoverySessions(email?: string): Promise<{
  mode: SessionsMode;
  upcoming: UpcomingSession[];
  live: UpcomingSession[];
}> {
  const params = new URLSearchParams({ live: "1" });
  if (email) params.set("email", email);
  const res = await fetch(`/api/sessions?${params}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Failed to load sessions");
  }
  const data = (await res.json()) as {
    mode: SessionsMode;
    upcoming: UpcomingSession[];
    live?: UpcomingSession[];
  };
  return {
    mode: data.mode,
    upcoming: data.upcoming ?? [],
    live: data.live ?? [],
  };
}

export async function proposeSessionApi(
  input: ProposeSessionInput,
): Promise<UpcomingSession> {
  const res = await fetch("/api/sessions/propose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as {
    session?: UpcomingSession;
    error?: string;
  };
  if (!res.ok || !data.session) {
    throw new Error(data.error || "Propose failed");
  }
  return data.session;
}

export async function createCoreHostSessionApi(
  input: CoreHostCreateSessionInput,
): Promise<UpcomingSession> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as {
    session?: UpcomingSession;
    error?: string;
  };
  if (!res.ok || !data.session) {
    throw new Error(data.error || "Core-host create failed");
  }
  return data.session;
}

export async function approveSessionApi(
  input: ApproveSessionInput,
): Promise<UpcomingSession> {
  const res = await fetch(`/api/sessions/${input.sessionId}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      asLive: input.asLive,
      approvedByHostId: input.approvedByHostId,
    }),
  });
  const data = (await res.json()) as {
    session?: UpcomingSession;
    error?: string;
  };
  if (!res.ok || !data.session) {
    throw new Error(data.error || "Approve failed");
  }
  return data.session;
}

export async function setReminderApi(
  input: ReminderInput,
): Promise<{ reminded: boolean }> {
  const res = await fetch("/api/reminders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as { reminded?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error || "Reminder failed");
  return { reminded: Boolean(data.reminded) };
}

export async function clearReminderApi(
  sessionId: string,
  email?: string,
): Promise<{ reminded: boolean }> {
  const qs = new URLSearchParams({ sessionId });
  if (email) qs.set("email", email);
  const res = await fetch(`/api/reminders?${qs}`, { method: "DELETE" });
  const data = (await res.json()) as { reminded?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error || "Clear reminder failed");
  return { reminded: false };
}

export async function requestHostMagicLinkApi(
  email: string,
): Promise<{ sent: boolean; mock: boolean }> {
  const res = await fetch("/api/auth/magic-link", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json()) as {
    sent?: boolean;
    mock?: boolean;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "Magic-link failed");
  return { sent: Boolean(data.sent), mock: Boolean(data.mock) };
}
