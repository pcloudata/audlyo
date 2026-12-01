import { createLiveKitClient, type LiveKitClient } from "@audlyo/livekit";
import type { SupabaseClient } from "@audlyo/supabase";
import { getServerSupabase } from "./supabase-server";

/** Server/client-safe factory: mocks when LiveKit / Supabase keys are unset. */
export function getLiveKitClient(): LiveKitClient {
  return createLiveKitClient({
    url: process.env.LIVEKIT_URL,
    publicUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL,
    apiKey: process.env.LIVEKIT_API_KEY,
    apiSecret: process.env.LIVEKIT_API_SECRET,
  });
}

export function getSupabaseClient(): SupabaseClient {
  return getServerSupabase();
}

export function integrationStatus() {
  const livekit = getLiveKitClient();
  const supabase = getSupabaseClient();
  return {
    livekit: livekit.mode,
    supabase: supabase.mode,
  };
}
