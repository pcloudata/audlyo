import {
  createLiveKitClient,
  readLiveKitEnvFromProcess,
  type LiveKitClient,
} from "@audlyo/livekit";
import type { SupabaseClient } from "@audlyo/supabase";
import { getServerSupabase } from "./supabase-server";

/** Server/client-safe factory: mocks when LiveKit / Supabase keys are unset. */
export function getLiveKitClient(): LiveKitClient {
  return createLiveKitClient(readLiveKitEnvFromProcess());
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
