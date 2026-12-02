import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import {
  isLiveKitServerConfigured,
  liveKitHttpHost,
  type LiveKitEnv,
} from "./env";

export type LiveKitCredentialsCode =
  | "ok"
  | "incomplete"
  | "secret_mismatch"
  | "unreachable"
  | "timeout"
  | "unknown";

export interface LiveKitCredentialsProbe {
  /** null when not configured (skipped); true/false after probe. */
  ok: boolean | null;
  /** Machine-readable classification — never includes secrets. */
  code: LiveKitCredentialsCode | null;
  /** Short safe reason — never includes secrets or raw tokens. */
  reason: string | null;
  /** HTTP status from the join-path validate call, when available. */
  httpStatus: number | null;
  /** Whether RoomService listRooms also succeeded (null if skipped). */
  roomServiceOk: boolean | null;
}

function classifyAuthFailure(message: string, status: number | null): {
  code: LiveKitCredentialsCode;
  reason: string;
} {
  const lower = message.toLowerCase();
  if (
    lower.includes("invalid token") ||
    lower.includes("invalid api key") ||
    lower.includes("invalid authorization") ||
    (status === 401 && lower.includes("invalid"))
  ) {
    return {
      code: "secret_mismatch",
      reason:
        "LiveKit rejected the signed token for this API key (secret does not match key, or key is not on this project). Re-copy LIVEKIT_API_KEY + LIVEKIT_API_SECRET together from cloud.livekit.io → Settings → Keys for this project host (no wrapping quotes), then redeploy on Vercel.",
    };
  }
  if (
    status === 401 ||
    lower.includes("unauthorized") ||
    lower.includes("unauthenticated") ||
    lower.includes("permission")
  ) {
    return {
      code: "secret_mismatch",
      reason:
        "LiveKit rejected API credentials for this project URL — set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET from the same Cloud project (and match NEXT_PUBLIC_LIVEKIT_URL host).",
    };
  }
  return {
    code: "unknown",
    reason: `LiveKit credentials probe failed (${message.slice(0, 160)})`,
  };
}

/**
 * Probe LiveKit Cloud the same way a client join does: mint a short-lived
 * roomJoin JWT with the configured key/secret, then GET /rtc/validate.
 *
 * Docs: successful validate ⇒ signature matches the project's secret for iss.
 * RoomService listRooms is a secondary check (admin API / roomList grant).
 */
export async function probeLiveKitCredentials(
  env: LiveKitEnv,
  options: { timeoutMs?: number } = {},
): Promise<LiveKitCredentialsProbe> {
  if (!isLiveKitServerConfigured(env)) {
    return {
      ok: null,
      code: "incomplete",
      reason: "LiveKit server env incomplete",
      httpStatus: null,
      roomServiceOk: null,
    };
  }

  const timeoutMs = options.timeoutMs ?? 5000;
  const host = liveKitHttpHost(env).replace(/\/$/, "");

  let joinToken: string;
  try {
    const at = new AccessToken(env.apiKey!, env.apiSecret!, {
      identity: `status-probe-${Date.now().toString(36)}`,
      ttl: "2m",
    });
    at.addGrant({
      roomJoin: true,
      room: "__audlyo_credentials_probe__",
      canSubscribe: true,
      canPublish: false,
    });
    joinToken = await at.toJwt();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: "unknown",
      reason: `Failed to mint probe token (${message.slice(0, 120)})`,
      httpStatus: null,
      roomServiceOk: null,
    };
  }

  let httpStatus: number | null = null;
  let validateBody = "";
  try {
    const validateUrl = new URL("/rtc/validate", `${host}/`);
    validateUrl.searchParams.set("access_token", joinToken);
    const response = await Promise.race([
      fetch(validateUrl, { method: "GET", redirect: "manual" }),
      new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error(`LiveKit credentials probe timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
    httpStatus = response.status;
    validateBody = (await response.text()).trim();

    if (response.ok && validateBody.toLowerCase().includes("success")) {
      // Join-path secret is good — also probe RoomService for grant-publish health.
      const roomService = await probeRoomService(env, Math.min(timeoutMs, 4000));
      return {
        ok: true,
        code: "ok",
        reason: roomService.ok
          ? null
          : `Join credentials OK, but RoomService failed (${roomService.reason ?? "unknown"}) — grant-publish may not work.`,
        httpStatus,
        roomServiceOk: roomService.ok,
      };
    }

    const classified = classifyAuthFailure(
      validateBody || response.statusText || `HTTP ${response.status}`,
      response.status,
    );
    return {
      ok: false,
      code: classified.code,
      reason: classified.reason,
      httpStatus,
      roomServiceOk: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const lower = message.toLowerCase();
    if (lower.includes("timed out")) {
      return {
        ok: false,
        code: "timeout",
        reason: message,
        httpStatus,
        roomServiceOk: null,
      };
    }
    // Fall back to RoomService if validate endpoint is unreachable.
    const roomService = await probeRoomService(env, timeoutMs);
    if (roomService.ok) {
      return {
        ok: true,
        code: "ok",
        reason: `rtc/validate unreachable (${message.slice(0, 80)}); RoomService listRooms OK`,
        httpStatus,
        roomServiceOk: true,
      };
    }
    if (roomService.code === "secret_mismatch") {
      return {
        ok: false,
        code: "secret_mismatch",
        reason: roomService.reason,
        httpStatus: roomService.httpStatus ?? httpStatus,
        roomServiceOk: false,
      };
    }
    return {
      ok: false,
      code: "unreachable",
      reason: `LiveKit credentials probe unreachable (${message.slice(0, 120)})`,
      httpStatus,
      roomServiceOk: roomService.ok,
    };
  }
}

async function probeRoomService(
  env: LiveKitEnv,
  timeoutMs: number,
): Promise<{
  ok: boolean;
  code: LiveKitCredentialsCode;
  reason: string | null;
  httpStatus: number | null;
}> {
  const host = liveKitHttpHost(env);
  const client = new RoomServiceClient(host, env.apiKey!, env.apiSecret!);

  try {
    await Promise.race([
      client.listRooms(),
      new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error(`LiveKit RoomService probe timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
    return { ok: true, code: "ok", reason: null, httpStatus: 200 };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      err && typeof err === "object" && "status" in err
        ? Number((err as { status: unknown }).status)
        : null;
    if (message.toLowerCase().includes("timed out")) {
      return { ok: false, code: "timeout", reason: message, httpStatus: status };
    }
    const classified = classifyAuthFailure(message, Number.isFinite(status) ? status : null);
    return {
      ok: false,
      code: classified.code,
      reason: classified.reason,
      httpStatus: Number.isFinite(status) ? status : null,
    };
  }
}
