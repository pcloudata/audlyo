import { createClient, type SupabaseClient as JsClient } from "@supabase/supabase-js";
import type {
  ApproveSessionInput,
  CoreHostCreateSessionInput,
  ProposeSessionInput,
  ReminderInput,
  UpcomingSession,
} from "@audlyo/shared";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
  type SupabaseEnv,
} from "./env";
import {
  proposeStartsAt,
  sessionRowToUpcoming,
  slugifyTitle,
  type SessionRow,
} from "./map";

export interface AuthSession {
  email: string;
  /** Magic-link hosts only in v1 */
  role: "host" | "speaker" | "listener" | "core_host";
}

/** Row from public.hosts (magic-link gated Studio / core-host APIs). */
export interface HostProfile {
  id: string;
  email: string;
  displayName: string;
  role: "host" | "core_host" | "speaker";
  title: string;
  authUserId: string | null;
}

export interface MagicLinkResult {
  sent: boolean;
  mock: boolean;
  /** Present when Auth OTP failed after keys were configured */
  error?: string;
}

export interface SupabaseClient {
  readonly mode: "mock" | "supabase";
  isConfigured(): boolean;
  listUpcoming(opts?: { remindEmail?: string }): Promise<UpcomingSession[]>;
  listLive(): Promise<UpcomingSession[]>;
  proposeSession(input: ProposeSessionInput): Promise<UpcomingSession>;
  /** Core-host create path — status live|upcoming immediately */
  createSessionAsCoreHost(
    input: CoreHostCreateSessionInput,
  ): Promise<UpcomingSession>;
  /** Approve community proposal: pending_review → upcoming|live */
  approveSession(input: ApproveSessionInput): Promise<UpcomingSession>;
  getSession(sessionId: string): Promise<UpcomingSession | null>;
  setReminder(input: ReminderInput): Promise<{ reminded: boolean }>;
  clearReminder(
    sessionId: string,
    email?: string,
  ): Promise<{ reminded: boolean }>;
  /**
   * Host magic-link — Auth OTP when configured; honest mock when unset.
   * `emailRedirectTo` should be the app `/auth/callback` origin allow-listed in Supabase Auth.
   */
  requestHostMagicLink(
    email: string,
    opts?: { emailRedirectTo?: string },
  ): Promise<MagicLinkResult>;
  /** Lookup host by email (case-insensitive). */
  findHostByEmail(email: string): Promise<HostProfile | null>;
  /** Lookup host by auth.users id. */
  findHostByAuthUserId(authUserId: string): Promise<HostProfile | null>;
  /** Attach auth.users id to an existing hosts row (best-effort). */
  linkHostAuthUser(
    hostId: string,
    authUserId: string,
  ): Promise<HostProfile | null>;
}

/**
 * In-memory mock for sessions + Remind Me when Supabase env vars are unset.
 */
export class MockSupabaseClient implements SupabaseClient {
  readonly mode = "mock" as const;
  private upcoming: UpcomingSession[] = [];
  private reminders = new Map<string, Set<string>>();

  constructor(seed: UpcomingSession[] = []) {
    this.upcoming = seed.map((s) => ({ ...s, reminded: false }));
    for (const s of seed) {
      if (s.reminded && s.remindEmail) {
        const set = this.reminders.get(s.id) ?? new Set();
        set.add(s.remindEmail);
        this.reminders.set(s.id, set);
      }
    }
  }

  isConfigured(): boolean {
    return false;
  }

  private isReminded(id: string, email?: string): boolean {
    // Match Cloud client: Reminded flags only resolve when an email is supplied.
    if (!email) return false;
    const set = this.reminders.get(id);
    if (!set || set.size === 0) return false;
    return set.has(email);
  }

  async listUpcoming(opts?: {
    remindEmail?: string;
  }): Promise<UpcomingSession[]> {
    return this.upcoming
      .filter((s) => s.status === "upcoming" || s.status === "pending_review")
      .map((s) => ({
        ...s,
        reminded: this.isReminded(s.id, opts?.remindEmail),
      }));
  }

  async listLive(): Promise<UpcomingSession[]> {
    return this.upcoming.filter((s) => s.status === "live");
  }

  async proposeSession(input: ProposeSessionInput): Promise<UpcomingSession> {
    const session: UpcomingSession = {
      id: `up-${Date.now()}`,
      utcHour: input.utcHour,
      utcMinute: 0,
      dayOffset: 0,
      dayLabel: "Today",
      durationMin: input.durationMin,
      category: input.category,
      title: input.title,
      abstract:
        input.abstract ||
        "Community-proposed live deep dive open for global listeners and vetted guest speakers.",
      hostName: input.hostName,
      hostRole: "Community Session Host",
      speakersCount: 1,
      reminded: true,
      status: "pending_review",
      remindEmail: input.hostEmail,
    };
    this.upcoming.unshift(session);
    const set = this.reminders.get(session.id) ?? new Set();
    set.add(input.hostEmail);
    this.reminders.set(session.id, set);
    return session;
  }

  async createSessionAsCoreHost(
    input: CoreHostCreateSessionInput,
  ): Promise<UpcomingSession> {
    const starts = new Date(input.startsAt);
    const session: UpcomingSession = {
      id: `core-${Date.now()}`,
      utcHour: starts.getUTCHours(),
      utcMinute: starts.getUTCMinutes(),
      dayOffset: 0,
      dayLabel: "Today",
      durationMin: input.durationMin,
      category: input.category,
      title: input.title,
      abstract: input.abstract || "",
      hostName: input.hostName,
      hostRole: input.hostRole || "Core Session Host",
      speakersCount: 1,
      reminded: false,
      status: input.status === "live" ? "live" : "upcoming",
      remindEmail: input.hostEmail,
    };
    this.upcoming.unshift(session);
    return session;
  }

  async approveSession(input: ApproveSessionInput): Promise<UpcomingSession> {
    const item = this.upcoming.find((u) => u.id === input.sessionId);
    if (!item) throw new Error(`Session not found: ${input.sessionId}`);
    if (item.status !== "pending_review") {
      throw new Error(`Session ${input.sessionId} is not pending_review`);
    }
    item.status = input.asLive ? "live" : "upcoming";
    item.hostRole =
      item.hostRole === "Community Session Host"
        ? "Approved Session Host"
        : item.hostRole;
    return { ...item };
  }

  async getSession(sessionId: string): Promise<UpcomingSession | null> {
    const item = this.upcoming.find((u) => u.id === sessionId);
    return item ? { ...item } : null;
  }

  async setReminder(input: ReminderInput): Promise<{ reminded: boolean }> {
    const email = input.email.trim();
    if (!email) throw new Error("email is required");
    const set = this.reminders.get(input.sessionId) ?? new Set();
    set.add(email);
    this.reminders.set(input.sessionId, set);
    const item = this.upcoming.find((u) => u.id === input.sessionId);
    if (item) {
      item.reminded = true;
      item.remindEmail = email;
    }
    return { reminded: true };
  }

  async clearReminder(
    sessionId: string,
    email?: string,
  ): Promise<{ reminded: boolean }> {
    if (email) {
      this.reminders.get(sessionId)?.delete(email.trim());
    } else {
      this.reminders.delete(sessionId);
    }
    const item = this.upcoming.find((u) => u.id === sessionId);
    if (item) item.reminded = false;
    return { reminded: false };
  }

  async requestHostMagicLink(
    _email: string,
    _opts?: { emailRedirectTo?: string },
  ): Promise<MagicLinkResult> {
    return { sent: true, mock: true };
  }

  async findHostByEmail(email: string): Promise<HostProfile | null> {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return null;
    // Mock: any email can act as core_host for local smoke of gated APIs.
    return {
      id: `mock-host-${trimmed}`,
      email: trimmed,
      displayName: trimmed.split("@")[0] || "Mock Host",
      role: "core_host",
      title: "Core Session Host",
      authUserId: null,
    };
  }

  async findHostByAuthUserId(_authUserId: string): Promise<HostProfile | null> {
    return null;
  }

  async linkHostAuthUser(
    hostId: string,
    authUserId: string,
  ): Promise<HostProfile | null> {
    if (!hostId.startsWith("mock-host-")) return null;
    const email = hostId.slice("mock-host-".length);
    return {
      id: hostId,
      email,
      displayName: email.split("@")[0] || "Mock Host",
      role: "core_host",
      title: "Core Session Host",
      authUserId,
    };
  }

  /** Test helper — seed/replace upcoming list */
  seedUpcoming(sessions: UpcomingSession[]): void {
    this.upcoming = sessions.map((s) => ({ ...s }));
  }
}

function adminClient(env: SupabaseEnv): JsClient {
  if (!env.url || !env.serviceRoleKey) {
    throw new Error("Supabase service role is not configured");
  }
  return createClient(env.url, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function anonClient(env: SupabaseEnv): JsClient {
  if (!env.url || !env.anonKey) {
    throw new Error("Supabase anon client is not configured");
  }
  return createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Real Supabase client (Postgres + Auth helpers).
 * Core-host create/approve require SUPABASE_SERVICE_ROLE_KEY.
 */
export class SupabaseCloudClient implements SupabaseClient {
  readonly mode = "supabase" as const;

  constructor(private readonly env: SupabaseEnv) {}

  isConfigured(): boolean {
    return isSupabaseConfigured(this.env);
  }

  private db(): JsClient {
    // Prefer service role for server reads when available (bypasses RLS edge cases)
    if (isSupabaseAdminConfigured(this.env)) return adminClient(this.env);
    return anonClient(this.env);
  }

  private async remindedIds(
    sessionIds: string[],
    email?: string,
  ): Promise<Set<string>> {
    if (!email || sessionIds.length === 0) return new Set();
    const { data, error } = await this.db()
      .from("remind_me")
      .select("session_id")
      .eq("email", email)
      .in("session_id", sessionIds);
    if (error) throw new Error(`remind_me lookup failed: ${error.message}`);
    return new Set((data ?? []).map((r: { session_id: string }) => r.session_id));
  }

  async listUpcoming(opts?: {
    remindEmail?: string;
  }): Promise<UpcomingSession[]> {
    const { data, error } = await this.db()
      .from("sessions")
      .select("*")
      .in("status", ["upcoming", "pending_review"])
      .order("starts_at", { ascending: true });
    if (error) throw new Error(`listUpcoming failed: ${error.message}`);
    const rows = (data ?? []) as SessionRow[];
    const reminded = await this.remindedIds(
      rows.map((r) => r.id),
      opts?.remindEmail,
    );
    return rows.map((r) => sessionRowToUpcoming(r, reminded.has(r.id)));
  }

  async listLive(): Promise<UpcomingSession[]> {
    const { data, error } = await this.db()
      .from("sessions")
      .select("*")
      .eq("status", "live")
      .order("starts_at", { ascending: true });
    if (error) throw new Error(`listLive failed: ${error.message}`);
    return ((data ?? []) as SessionRow[]).map((r) => sessionRowToUpcoming(r));
  }

  async proposeSession(input: ProposeSessionInput): Promise<UpcomingSession> {
    const client = anonClient(this.env);
    const slug = slugifyTitle(input.title);
    const row = {
      slug,
      title: input.title.trim(),
      abstract:
        input.abstract?.trim() ||
        "Community-proposed live deep dive open for global listeners and vetted guest speakers.",
      category: input.category,
      status: "pending_review" as const,
      starts_at: proposeStartsAt(input.utcHour),
      duration_min: input.durationMin,
      host_name: input.hostName.trim(),
      host_role: "Community Session Host",
      host_email: input.hostEmail.trim(),
      speakers_count: 1,
      livekit_room_name: slug,
      created_by_path: "community",
    };
    const { data, error } = await client
      .from("sessions")
      .insert(row)
      .select("*")
      .single();
    if (error) throw new Error(`proposeSession failed: ${error.message}`);

    // Auto-remind proposer (best-effort)
    if (input.hostEmail) {
      await client.from("remind_me").upsert(
        { session_id: data.id, email: input.hostEmail.trim() },
        { onConflict: "session_id,email" },
      );
    }

    return sessionRowToUpcoming(data as SessionRow, true);
  }

  async createSessionAsCoreHost(
    input: CoreHostCreateSessionInput,
  ): Promise<UpcomingSession> {
    if (!isSupabaseAdminConfigured(this.env)) {
      throw new Error(
        "Core-host create requires SUPABASE_SERVICE_ROLE_KEY on the server",
      );
    }
    const client = adminClient(this.env);
    const slug = input.slug || slugifyTitle(input.title);
    const status = input.status === "live" ? "live" : "upcoming";
    const row = {
      slug,
      title: input.title.trim(),
      abstract: input.abstract?.trim() || "",
      category: input.category,
      status,
      starts_at: input.startsAt,
      duration_min: input.durationMin,
      host_id: input.hostId ?? null,
      host_name: input.hostName.trim(),
      host_role: input.hostRole || "Core Session Host",
      host_email: input.hostEmail.trim(),
      speakers_count: 1,
      livekit_room_name: input.livekitRoomName || slug,
      created_by_path: "core_host",
      approved_at: new Date().toISOString(),
      approved_by: input.hostId ?? null,
    };
    const { data, error } = await client
      .from("sessions")
      .insert(row)
      .select("*")
      .single();
    if (error) throw new Error(`createSessionAsCoreHost failed: ${error.message}`);
    return sessionRowToUpcoming(data as SessionRow, false);
  }

  async approveSession(input: ApproveSessionInput): Promise<UpcomingSession> {
    if (!isSupabaseAdminConfigured(this.env)) {
      throw new Error(
        "Approve requires SUPABASE_SERVICE_ROLE_KEY on the server",
      );
    }
    const client = adminClient(this.env);
    const nextStatus = input.asLive ? "live" : "upcoming";
    const { data, error } = await client
      .from("sessions")
      .update({
        status: nextStatus,
        approved_at: new Date().toISOString(),
        approved_by: input.approvedByHostId ?? null,
        host_role: "Approved Session Host",
      })
      .eq("id", input.sessionId)
      .eq("status", "pending_review")
      .select("*")
      .single();
    if (error) throw new Error(`approveSession failed: ${error.message}`);
    return sessionRowToUpcoming(data as SessionRow, false);
  }

  async getSession(sessionId: string): Promise<UpcomingSession | null> {
    const { data, error } = await this.db()
      .from("sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();
    if (error) throw new Error(`getSession failed: ${error.message}`);
    if (!data) return null;
    return sessionRowToUpcoming(data as SessionRow, false);
  }

  async setReminder(input: ReminderInput): Promise<{ reminded: boolean }> {
    const email = input.email.trim();
    if (!email) throw new Error("email is required");
    const client = anonClient(this.env);
    const { error } = await client.from("remind_me").upsert(
      {
        session_id: input.sessionId,
        email,
      },
      { onConflict: "session_id,email" },
    );
    if (error) throw new Error(`setReminder failed: ${error.message}`);
    return { reminded: true };
  }

  async clearReminder(
    sessionId: string,
    email?: string,
  ): Promise<{ reminded: boolean }> {
    const client = anonClient(this.env);
    let query = client.from("remind_me").delete().eq("session_id", sessionId);
    if (email) query = query.eq("email", email.trim());
    const { error } = await query;
    if (error) throw new Error(`clearReminder failed: ${error.message}`);
    return { reminded: false };
  }

  /**
   * Magic-link for hosts/speakers via Supabase Auth OTP.
   * Returns mock when Auth env incomplete; never invents secrets.
   */
  async requestHostMagicLink(
    email: string,
    opts?: { emailRedirectTo?: string },
  ): Promise<MagicLinkResult> {
    const trimmed = email.trim();
    if (!trimmed) throw new Error("email is required");
    if (!isSupabaseConfigured(this.env)) {
      return { sent: true, mock: true };
    }
    const client = anonClient(this.env);
    const { error } = await client.auth.signInWithOtp({
      email: trimmed,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: opts?.emailRedirectTo,
      },
    });
    if (error) {
      return { sent: false, mock: false, error: error.message };
    }
    return { sent: true, mock: false };
  }

  private mapHostRow(row: {
    id: string;
    email: string;
    display_name: string;
    role: string;
    title: string;
    auth_user_id: string | null;
  }): HostProfile {
    const role =
      row.role === "core_host" || row.role === "speaker" ? row.role : "host";
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role,
      title: row.title,
      authUserId: row.auth_user_id,
    };
  }

  async findHostByEmail(email: string): Promise<HostProfile | null> {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return null;
    const { data, error } = await this.db()
      .from("hosts")
      .select("id, email, display_name, role, title, auth_user_id")
      .ilike("email", trimmed)
      .maybeSingle();
    if (error) throw new Error(`findHostByEmail failed: ${error.message}`);
    if (!data) return null;
    return this.mapHostRow(data);
  }

  async findHostByAuthUserId(authUserId: string): Promise<HostProfile | null> {
    if (!authUserId) return null;
    const { data, error } = await this.db()
      .from("hosts")
      .select("id, email, display_name, role, title, auth_user_id")
      .eq("auth_user_id", authUserId)
      .maybeSingle();
    if (error) throw new Error(`findHostByAuthUserId failed: ${error.message}`);
    if (!data) return null;
    return this.mapHostRow(data);
  }

  async linkHostAuthUser(
    hostId: string,
    authUserId: string,
  ): Promise<HostProfile | null> {
    if (!hostId || !authUserId) return null;
    if (!isSupabaseAdminConfigured(this.env) && !isSupabaseConfigured(this.env)) {
      return null;
    }
    const client = isSupabaseAdminConfigured(this.env)
      ? adminClient(this.env)
      : anonClient(this.env);
    const { data, error } = await client
      .from("hosts")
      .update({ auth_user_id: authUserId })
      .eq("id", hostId)
      .select("id, email, display_name, role, title, auth_user_id")
      .maybeSingle();
    if (error) {
      // Best-effort — RLS may block anon updates; service role preferred
      return null;
    }
    if (!data) return null;
    return this.mapHostRow(data);
  }
}

export function createSupabaseClient(
  env: SupabaseEnv = {},
  seed: UpcomingSession[] = [],
): SupabaseClient {
  if (isSupabaseConfigured(env)) {
    return new SupabaseCloudClient(env);
  }
  return new MockSupabaseClient(seed);
}
