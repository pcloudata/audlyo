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
  /** Length of API key after sanitization — not the key. */
  apiKeyLen: number | null;
  /** Length of API secret after sanitization — not the secret. */
  apiSecretLen: number | null;
  /**
   * True when the raw secret looked like it was wrapped in quotes before
   * sanitization (common Vercel/.env paste mistake).
   */
  apiSecretHadWrappingQuotes: boolean;
}

/**
 * Sanitize a process env value for LiveKit credentials.
 * Trims whitespace/BOM/CR, strips zero-width chars, and removes a single
 * matching pair of wrapping quotes (Vercel paste from `.env` files).
 */
export function sanitizeEnvValue(value: string | undefined): string | undefined {
  if (value == null) return undefined;
  let v = value.replace(/^\uFEFF/, "").replace(/[\u200B-\u200D\uFEFF]/g, "");
  v = v.trim().replace(/\r\n/g, "\n").replace(/\r/g, "");
  v = v.trim();
  if (
    v.length >= 2 &&
    ((v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'")))
  ) {
    v = v.slice(1, -1).trim();
  }
  return v.length > 0 ? v : undefined;
}

/** @deprecated use sanitizeEnvValue — kept for call-site clarity in older tests. */
function trimOrUndefined(value: string | undefined): string | undefined {
  return sanitizeEnvValue(value);
}

/** True when raw value (before sanitize) has matching wrapping quotes after trim. */
export function hasWrappingQuotes(value: string | undefined): boolean {
  if (value == null) return false;
  const v = value.replace(/^\uFEFF/, "").trim();
  return (
    v.length >= 2 &&
    ((v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'")))
  );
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

/**
 * Read LiveKit env plus paste-diagnostics that need the raw secret string
 * (wrapping quotes) before sanitization.
 */
export function readLiveKitEnvWithMeta(
  env: Record<string, string | undefined> = process.env,
): { livekit: LiveKitEnv; apiSecretHadWrappingQuotes: boolean } {
  return {
    livekit: readLiveKitEnvFromProcess(env),
    apiSecretHadWrappingQuotes: hasWrappingQuotes(env.LIVEKIT_API_SECRET),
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
export function diagnoseLiveKitConfig(
  env: LiveKitEnv,
  options: { apiSecretHadWrappingQuotes?: boolean } = {},
): LiveKitConfigDiagnosis {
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
    apiKeyLen: env.apiKey ? env.apiKey.length : null,
    apiSecretLen: env.apiSecret ? env.apiSecret.length : null,
    apiSecretHadWrappingQuotes: Boolean(options.apiSecretHadWrappingQuotes),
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

/** Default explicit-dispatch name — must match apps/captions-agent. */
export const DEFAULT_CAPTIONS_AGENT_NAME = "audlyo-captions";

export type CaptionsMode = "unset" | "enabled" | "misconfig";

export interface CaptionsEnv {
  /** When true, web app dispatches the captions agent and UI expects live STT. */
  enabled: boolean;
  /** Explicit agent dispatch name (LiveKit Agents). */
  agentName: string;
  /** Inference model id (documentation / status only — agent process owns STT). */
  sttModel: string;
  /** Monolingual language code (documentation / status only). */
  sttLanguage: string;
}

export interface CaptionsStatus {
  mode: CaptionsMode;
  enabled: boolean;
  agentName: string | null;
  sttModel: string;
  sttLanguage: string;
  /** LiveKit server credentials present (required for Inference + dispatch). */
  livekitConfigured: boolean;
  /** Why mode is unset / misconfig — safe for clients. */
  reason: string | null;
}

export interface CaptionsDispatchResult {
  ok: boolean;
  skipped: boolean;
  mock: boolean;
  agentName: string;
  roomName: string;
  dispatchId?: string;
  alreadyPresent?: boolean;
  message?: string;
}

export function readCaptionsEnvFromProcess(
  env: Record<string, string | undefined> = process.env,
): CaptionsEnv {
  const flag = sanitizeEnvValue(env.LIVEKIT_CAPTIONS_ENABLED)?.toLowerCase();
  const enabled =
    flag === "1" || flag === "true" || flag === "yes" || flag === "on";
  const agentName =
    sanitizeEnvValue(env.LIVEKIT_CAPTIONS_AGENT_NAME) ||
    DEFAULT_CAPTIONS_AGENT_NAME;
  const sttModel =
    sanitizeEnvValue(env.LIVEKIT_CAPTIONS_STT_MODEL) || "deepgram/nova-3";
  const sttLanguage =
    sanitizeEnvValue(env.LIVEKIT_CAPTIONS_STT_LANGUAGE) || "en";
  return { enabled, agentName, sttModel, sttLanguage };
}

/** Safe status for APIs / Studio — never includes secrets. */
export function diagnoseCaptionsConfig(
  livekit: LiveKitEnv,
  captions: CaptionsEnv = readCaptionsEnvFromProcess(),
): CaptionsStatus {
  const livekitConfigured = isLiveKitServerConfigured(livekit);
  const sttModel = captions.sttModel;
  const sttLanguage = captions.sttLanguage;

  if (!captions.enabled) {
    return {
      mode: "unset",
      enabled: false,
      agentName: null,
      sttModel,
      sttLanguage,
      livekitConfigured,
      reason:
        "LIVEKIT_CAPTIONS_ENABLED is not set — Studio keeps demo/idle captions; no agent dispatch.",
    };
  }

  if (!livekitConfigured) {
    return {
      mode: "misconfig",
      enabled: true,
      agentName: captions.agentName,
      sttModel,
      sttLanguage,
      livekitConfigured: false,
      reason:
        "Captions enabled but LiveKit URL/key/secret incomplete — cannot dispatch Inference STT agent.",
    };
  }

  return {
    mode: "enabled",
    enabled: true,
    agentName: captions.agentName,
    sttModel,
    sttLanguage,
    livekitConfigured: true,
    reason: null,
  };
}
