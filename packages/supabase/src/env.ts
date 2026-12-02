export interface SupabaseEnv {
  /** Project URL — SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL */
  url?: string;
  /** Anon / publishable key — SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY */
  anonKey?: string;
  /** Server-only service role (approve / core-host create) */
  serviceRoleKey?: string;
}

export function readSupabaseEnvFromProcess(
  env: Record<string, string | undefined> = process.env,
): SupabaseEnv {
  return {
    url: env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

/** True when URL + anon key are present (read / propose / remind / magic-link). */
export function isSupabaseConfigured(env: SupabaseEnv): boolean {
  return Boolean(env.url && env.anonKey);
}

/** True when service role is present (core-host create / approve). */
export function isSupabaseAdminConfigured(env: SupabaseEnv): boolean {
  return Boolean(env.url && env.serviceRoleKey);
}

/**
 * Canonical public app origin for Auth emailRedirectTo / Site URL.
 * Prefer NEXT_PUBLIC_APP_URL, then SITE_URL. No trailing slash.
 * Never invent a production host — callers may fall back to request origin.
 */
export function readAppUrlFromProcess(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const raw = (env.NEXT_PUBLIC_APP_URL || env.SITE_URL || "").trim();
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return undefined;
    return u.origin;
  } catch {
    return undefined;
  }
}

/** Auth callback path (must be listed in Supabase Auth redirect allow-list). */
export const AUTH_CALLBACK_PATH = "/auth/callback";

export function authCallbackUrl(appOrigin: string): string {
  const origin = appOrigin.replace(/\/$/, "");
  return `${origin}${AUTH_CALLBACK_PATH}`;
}
