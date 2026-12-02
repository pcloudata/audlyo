import { readAppUrlFromProcess } from "@audlyo/supabase";

/**
 * Resolve the public app origin for Auth redirects.
 * Prefer NEXT_PUBLIC_APP_URL / SITE_URL; else the incoming request origin.
 */
export function resolveAppOrigin(req?: Request): string {
  const fromEnv = readAppUrlFromProcess();
  if (fromEnv) return fromEnv;
  if (req) {
    try {
      return new URL(req.url).origin;
    } catch {
      // fall through
    }
  }
  return "http://localhost:3000";
}
