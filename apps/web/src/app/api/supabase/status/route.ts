import { NextResponse } from "next/server";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
  readSupabaseEnvFromProcess,
} from "@audlyo/supabase";

export const runtime = "nodejs";

/** Safe status probe — never returns secrets. */
export async function GET() {
  const env = readSupabaseEnvFromProcess();
  const configured = isSupabaseConfigured(env);
  const adminConfigured = isSupabaseAdminConfigured(env);
  let host: string | null = null;
  if (configured && env.url) {
    try {
      host = new URL(env.url).host;
    } catch {
      host = null;
    }
  }
  return NextResponse.json({
    mode: configured ? "supabase" : "mock",
    configured,
    adminConfigured,
    /** Hostname only for debugging wiring */
    projectHost: host,
  });
}
