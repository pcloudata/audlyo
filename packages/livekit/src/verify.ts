import { RoomServiceClient } from "livekit-server-sdk";
import {
  isLiveKitServerConfigured,
  liveKitHttpHost,
  type LiveKitEnv,
} from "./env";

export interface LiveKitCredentialsProbe {
  /** null when not configured (skipped); true/false after probe. */
  ok: boolean | null;
  /** Short safe reason — never includes secrets or raw tokens. */
  reason: string | null;
}

/**
 * Probe LiveKit Cloud with RoomService listRooms.
 * Catches URL + key/secret project mismatch (401) without minting a join token.
 */
export async function probeLiveKitCredentials(
  env: LiveKitEnv,
  options: { timeoutMs?: number } = {},
): Promise<LiveKitCredentialsProbe> {
  if (!isLiveKitServerConfigured(env)) {
    return { ok: null, reason: "LiveKit server env incomplete" };
  }

  const timeoutMs = options.timeoutMs ?? 4000;
  const host = liveKitHttpHost(env);
  const client = new RoomServiceClient(host, env.apiKey!, env.apiSecret!);

  try {
    await Promise.race([
      client.listRooms(),
      new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error(`LiveKit credentials probe timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
    return { ok: true, reason: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const lower = message.toLowerCase();
    if (
      lower.includes("401") ||
      lower.includes("unauthorized") ||
      lower.includes("invalid") ||
      lower.includes("permission")
    ) {
      return {
        ok: false,
        reason:
          "LiveKit rejected API credentials for this project URL — set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET from the same Cloud project (and match NEXT_PUBLIC_LIVEKIT_URL host).",
      };
    }
    if (lower.includes("timed out")) {
      return { ok: false, reason: message };
    }
    return {
      ok: false,
      reason: `LiveKit credentials probe failed (${message.slice(0, 160)})`,
    };
  }
}
