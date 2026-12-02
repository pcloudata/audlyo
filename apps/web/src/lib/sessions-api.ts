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
    credentials: "same-origin",
  });
  const data = (await res.json()) as {
    session?: UpcomingSession;
    error?: string;
    code?: string;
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
    credentials: "same-origin",
  });
  const data = (await res.json()) as {
    session?: UpcomingSession;
    error?: string;
    code?: string;
  };
  if (!res.ok || !data.session) {
    throw new Error(data.error || "Approve failed");
  }
  return data.session;
}

export type RemindMailMode = "resend" | "unset";

export async function fetchRemindStatus(): Promise<{
  mode: SessionsMode;
  configured: boolean;
  mailMode: RemindMailMode;
  mailConfigured: boolean;
}> {
  const res = await fetch("/api/reminders/status");
  if (!res.ok) {
    return {
      mode: "mock",
      configured: false,
      mailMode: "unset",
      mailConfigured: false,
    };
  }
  const data = (await res.json()) as {
    mode?: SessionsMode;
    configured?: boolean;
    mailMode?: RemindMailMode;
    mailConfigured?: boolean;
  };
  return {
    mode: data.mode === "supabase" ? "supabase" : "mock",
    configured: Boolean(data.configured),
    mailMode: data.mailMode === "resend" ? "resend" : "unset",
    mailConfigured: Boolean(data.mailConfigured),
  };
}

export async function setReminderApi(
  input: ReminderInput,
): Promise<{
  reminded: boolean;
  emailed: boolean;
  mailMode: RemindMailMode;
  mode: SessionsMode;
}> {
  const res = await fetch("/api/reminders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as {
    reminded?: boolean;
    emailed?: boolean;
    mailMode?: RemindMailMode;
    mode?: SessionsMode;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "Reminder failed");
  return {
    reminded: Boolean(data.reminded),
    emailed: Boolean(data.emailed),
    mailMode: data.mailMode === "resend" ? "resend" : "unset",
    mode: data.mode === "supabase" ? "supabase" : "mock",
  };
}

export async function clearReminderApi(
  sessionId: string,
  email: string,
): Promise<{ reminded: boolean }> {
  const qs = new URLSearchParams({
    sessionId,
    email: email.trim(),
  });
  const res = await fetch(`/api/reminders?${qs}`, { method: "DELETE" });
  const data = (await res.json()) as { reminded?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error || "Clear reminder failed");
  return { reminded: false };
}

export async function requestHostMagicLinkApi(
  email: string,
): Promise<{
  sent: boolean;
  mock: boolean;
  sessionEstablished?: boolean;
  emailRedirectTo?: string;
}> {
  const res = await fetch("/api/auth/magic-link", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
    credentials: "same-origin",
  });
  const data = (await res.json()) as {
    sent?: boolean;
    mock?: boolean;
    sessionEstablished?: boolean;
    emailRedirectTo?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "Magic-link failed");
  return {
    sent: Boolean(data.sent),
    mock: Boolean(data.mock),
    sessionEstablished: Boolean(data.sessionEstablished),
    emailRedirectTo: data.emailRedirectTo,
  };
}

export type HostSessionPayload = {
  mode: SessionsMode;
  email: string;
  userId: string | null;
  canHost: boolean;
  canCoreHost: boolean;
  host: {
    id: string;
    email: string;
    displayName: string;
    role: "host" | "core_host" | "speaker";
    title: string;
  } | null;
};

export async function fetchHostSession(): Promise<{
  authenticated: boolean;
  session: HostSessionPayload | null;
}> {
  const res = await fetch("/api/auth/session", { credentials: "same-origin" });
  if (!res.ok) return { authenticated: false, session: null };
  const data = (await res.json()) as {
    authenticated?: boolean;
    session?: HostSessionPayload | null;
  };
  return {
    authenticated: Boolean(data.authenticated),
    session: data.session ?? null,
  };
}

export async function signOutHostApi(): Promise<void> {
  const res = await fetch("/api/auth/sign-out", {
    method: "POST",
    credentials: "same-origin",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Sign-out failed");
  }
}
