export interface LiveKitEnv {
  /** Server-side LiveKit host (wss://… or https://…) */
  url?: string;
  apiKey?: string;
  apiSecret?: string;
  /** Browser-facing WebSocket URL (should match `url` host) */
  publicUrl?: string;
}

export type LiveKitMode = "mock" | "livekit" | "misconfig";

export interface LiveKitConfigDiagnosis {
  /** True when a project URL + API key + API secret are all present (trimmed). */
  configured: boolean;
  /** Header / status mode — never "livekit" unless keys + matching hosts. */
  mode: LiveKitMode;
  /** Env var names that are missing or blank after trim. */
  missing: string[];
  /** Hostname from LIVEKIT_URL (or null). */
  serverUrlHost: string | null;
  /** Hostname used for browser connect (or null). */
  publicUrlHost: string | null;
  /**
   * null when fewer than two URL env vars are set;
   * true when LIVEKIT_URL and NEXT_PUBLIC_LIVEKIT_URL share a host;
   * false when both are set but disagree (cross-project misconfig).
   */
  urlHostsMatch: boolean | null;
  /** First 8 chars of API key for dashboard cross-check — not a secret. */
  apiKeyPrefix: string | null;
}

function trimOrUndefined(value: string | undefined): string | undefined {
  if (value == null) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function readLiveKitEnvFromProcess(
  env: Record<string, string | undefined> = process.env,
): LiveKitEnv {
  return {
    url: trimOrUndefined(env.LIVEKIT_URL),
    apiKey: trimOrUndefined(env.LIVEKIT_API_KEY),
    apiSecret: trimOrUndefined(env.LIVEKIT_API_SECRET),
    publicUrl: trimOrUndefined(env.NEXT_PUBLIC_LIVEKIT_URL),
  };
}

/** Hostname from a LiveKit wss/https URL, or null if unparseable. */
export function liveKitUrlHost(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const normalized = raw
      .replace(/^wss:/i, "https:")
      .replace(/^ws:/i, "http:");
    return new URL(normalized).host || null;
  } catch {
    return null;
  }
}

/**
 * True when server can attempt token mint / RoomService.
 * Requires a project URL (server or public) plus both API credentials.
 * Public URL alone is not enough — that must not flip mode to "livekit".
 */
export function isLiveKitServerConfigured(env: LiveKitEnv): boolean {
  return Boolean((env.url || env.publicUrl) && env.apiKey && env.apiSecret);
}

/** Safe diagnosis for status APIs — never includes secret values. */
export function diagnoseLiveKitConfig(env: LiveKitEnv): LiveKitConfigDiagnosis {
  const missing: string[] = [];
  if (!env.url && !env.publicUrl) missing.push("LIVEKIT_URL");
  if (!env.apiKey) missing.push("LIVEKIT_API_KEY");
  if (!env.apiSecret) missing.push("LIVEKIT_API_SECRET");

  const serverUrlHost = liveKitUrlHost(env.url);
  const explicitPublicHost = liveKitUrlHost(env.publicUrl);
  const connectHost = liveKitUrlHost(liveKitWsUrl(env));

  let urlHostsMatch: boolean | null = null;
  if (env.url && env.publicUrl) {
    urlHostsMatch =
      serverUrlHost != null &&
      explicitPublicHost != null &&
      serverUrlHost === explicitPublicHost;
  }

  const configured = isLiveKitServerConfigured(env);
  const partial =
    !configured &&
    Boolean(env.url || env.publicUrl || env.apiKey || env.apiSecret);

  let mode: LiveKitMode = "mock";
  if (configured && urlHostsMatch === false) {
    mode = "misconfig";
  } else if (configured) {
    mode = "livekit";
  } else if (partial) {
    // e.g. NEXT_PUBLIC_LIVEKIT_URL alone — do not imply join works.
    mode = "misconfig";
  }

  return {
    configured,
    mode,
    missing,
    serverUrlHost,
    publicUrlHost: explicitPublicHost || connectHost,
    urlHostsMatch,
    apiKeyPrefix: env.apiKey ? env.apiKey.slice(0, 8) : null,
  };
}

/** Host URL for RoomServiceClient (HTTP API, not wss). */
export function liveKitHttpHost(env: LiveKitEnv): string {
  // Prefer server LIVEKIT_URL — keys are paired with this project.
  const raw = env.url || env.publicUrl || "";
  return raw.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
}

/**
 * Browser connect URL returned from token mint.
 * Prefer LIVEKIT_URL (same project as API key/secret) over NEXT_PUBLIC_*.
 * Client connects via the URL in the token response, not by reading
 * NEXT_PUBLIC_LIVEKIT_URL directly — server URL is the source of truth.
 */
export function liveKitWsUrl(env: LiveKitEnv): string {
  const raw = env.url || env.publicUrl || "";
  if (raw.startsWith("http://")) return raw.replace(/^http:/i, "ws:");
  if (raw.startsWith("https://")) return raw.replace(/^https:/i, "wss:");
  return raw;
}
