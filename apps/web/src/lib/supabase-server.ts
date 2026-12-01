import {
  createSupabaseClient,
  MockSupabaseClient,
  readSupabaseEnvFromProcess,
  type SupabaseClient,
} from "@audlyo/supabase";
import { INITIAL_UPCOMING } from "./data";

/**
 * Process-local client. Mock mode reuses one in-memory instance so
 * propose → approve / remind flows work across API routes in the same Node process.
 * Supabase mode constructs a thin Cloud client (stateless HTTP).
 */
let cached: SupabaseClient | null = null;
let cachedKey = "";

function envKey(): string {
  const env = readSupabaseEnvFromProcess();
  return `${env.url || ""}|${env.anonKey ? "anon" : ""}|${env.serviceRoleKey ? "svc" : ""}`;
}

export function getServerSupabase(): SupabaseClient {
  const key = envKey();
  if (cached && cachedKey === key) return cached;
  const env = readSupabaseEnvFromProcess();
  cached = createSupabaseClient(env, INITIAL_UPCOMING);
  cachedKey = key;
  return cached;
}

/** Test helper — reset mock cache (e.g. after env change). */
export function resetServerSupabaseCache(): void {
  cached = null;
  cachedKey = "";
}

export function isMockServerSupabase(
  client: SupabaseClient,
): client is MockSupabaseClient {
  return client.mode === "mock";
}
