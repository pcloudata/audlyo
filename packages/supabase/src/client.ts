import type {
  ProposeSessionInput,
  ReminderInput,
  UpcomingSession,
} from "@audlyo/shared";

export interface AuthSession {
  email: string;
  /** Magic-link hosts only in v1 */
  role: "host" | "speaker" | "listener";
}

export interface SupabaseClient {
  readonly mode: "mock" | "supabase";
  isConfigured(): boolean;
  listUpcoming(): Promise<UpcomingSession[]>;
  proposeSession(input: ProposeSessionInput): Promise<UpcomingSession>;
  setReminder(input: ReminderInput): Promise<{ reminded: boolean }>;
  clearReminder(sessionId: string): Promise<{ reminded: boolean }>;
  /** Host magic-link — stubbed until Auth is wired */
  requestHostMagicLink(email: string): Promise<{ sent: boolean; mock: boolean }>;
}

export interface SupabaseEnv {
  url?: string;
  anonKey?: string;
  serviceRoleKey?: string;
}

function hasKeys(env: SupabaseEnv): boolean {
  return Boolean(env.url && env.anonKey);
}

/**
 * In-memory mock for sessions + Remind Me when Supabase env vars are unset.
 */
export class MockSupabaseClient implements SupabaseClient {
  readonly mode = "mock" as const;
  private upcoming: UpcomingSession[] = [];
  private reminders = new Set<string>();

  constructor(seed: UpcomingSession[] = []) {
    this.upcoming = seed.map((s) => ({ ...s }));
    for (const s of this.upcoming) {
      if (s.reminded) this.reminders.add(s.id);
    }
  }

  isConfigured(): boolean {
    return false;
  }

  async listUpcoming(): Promise<UpcomingSession[]> {
    return this.upcoming.map((s) => ({
      ...s,
      reminded: this.reminders.has(s.id),
    }));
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
    this.reminders.add(session.id);
    return session;
  }

  async setReminder(input: ReminderInput): Promise<{ reminded: boolean }> {
    this.reminders.add(input.sessionId);
    const item = this.upcoming.find((u) => u.id === input.sessionId);
    if (item) {
      item.reminded = true;
      item.remindEmail = input.email;
    }
    return { reminded: true };
  }

  async clearReminder(sessionId: string): Promise<{ reminded: boolean }> {
    this.reminders.delete(sessionId);
    const item = this.upcoming.find((u) => u.id === sessionId);
    if (item) item.reminded = false;
    return { reminded: false };
  }

  async requestHostMagicLink(_email: string): Promise<{ sent: boolean; mock: boolean }> {
    return { sent: true, mock: true };
  }

  /** Test helper — seed/replace upcoming list */
  seedUpcoming(sessions: UpcomingSession[]): void {
    this.upcoming = sessions.map((s) => ({ ...s }));
  }
}

/**
 * Placeholder for a real Supabase client (Postgres + Auth helpers).
 */
export class SupabaseCloudClient implements SupabaseClient {
  readonly mode = "supabase" as const;

  constructor(private readonly env: SupabaseEnv) {}

  isConfigured(): boolean {
    return hasKeys(this.env);
  }

  async listUpcoming(): Promise<UpcomingSession[]> {
    throw new Error(
      "Supabase client is configured but the query adapter is not implemented yet.",
    );
  }

  async proposeSession(_input: ProposeSessionInput): Promise<UpcomingSession> {
    throw new Error("Supabase proposeSession not implemented yet.");
  }

  async setReminder(_input: ReminderInput): Promise<{ reminded: boolean }> {
    throw new Error("Supabase setReminder not implemented yet.");
  }

  async clearReminder(_sessionId: string): Promise<{ reminded: boolean }> {
    throw new Error("Supabase clearReminder not implemented yet.");
  }

  async requestHostMagicLink(_email: string): Promise<{ sent: boolean; mock: boolean }> {
    throw new Error("Supabase magic-link not implemented yet.");
  }
}

export function createSupabaseClient(
  env: SupabaseEnv = {},
  seed: UpcomingSession[] = [],
): SupabaseClient {
  if (hasKeys(env)) {
    return new SupabaseCloudClient(env);
  }
  return new MockSupabaseClient(seed);
}
