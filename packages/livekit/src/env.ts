export interface LiveKitEnv {
  /** Server-side LiveKit host (wss://… or https://…) */
  url?: string;
  apiKey?: string;
  apiSecret?: string;
  /** Browser-facing WebSocket URL */
  publicUrl?: string;
}

export function readLiveKitEnvFromProcess(
  env: Record<string, string | undefined> = process.env,
): LiveKitEnv {
  return {
    url: env.LIVEKIT_URL,
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
    publicUrl: env.NEXT_PUBLIC_LIVEKIT_URL || env.LIVEKIT_URL,
  };
}

/** True when server can mint tokens / call RoomService. */
export function isLiveKitServerConfigured(env: LiveKitEnv): boolean {
  return Boolean((env.url || env.publicUrl) && env.apiKey && env.apiSecret);
}

/** Host URL for RoomServiceClient (HTTP API, not wss). */
export function liveKitHttpHost(env: LiveKitEnv): string {
  const raw = env.url || env.publicUrl || "";
  return raw
    .replace(/^wss:/i, "https:")
    .replace(/^ws:/i, "http:");
}

/** Browser connect URL (prefer public wss). */
export function liveKitWsUrl(env: LiveKitEnv): string {
  const raw = env.publicUrl || env.url || "";
  if (raw.startsWith("http://")) return raw.replace(/^http:/i, "ws:");
  if (raw.startsWith("https://")) return raw.replace(/^https:/i, "wss:");
  return raw;
}
