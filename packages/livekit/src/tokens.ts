import {
  AccessToken,
  RoomAgentDispatch,
  RoomConfiguration,
} from "livekit-server-sdk";
import type { JoinTokenRequest, UserRole } from "@audlyo/shared";
import {
  diagnoseCaptionsConfig,
  diagnoseLiveKitConfig,
  isLiveKitServerConfigured,
  liveKitWsUrl,
  readCaptionsEnvFromProcess,
  type CaptionsEnv,
  type LiveKitEnv,
} from "./env";

export interface MintedToken {
  token: string;
  url: string;
  roomName: string;
  identity: string;
  canPublish: boolean;
  mock: false;
}

export interface MockToken {
  token: null;
  url: null;
  roomName: string;
  identity: string;
  canPublish: boolean;
  mock: true;
}

export type TokenResult = MintedToken | MockToken;

export class LiveKitConfigError extends Error {
  readonly code = "LIVEKIT_MISCONFIG" as const;
  readonly missing: string[];
  readonly urlHostsMatch: boolean | null;

  constructor(message: string, diagnosis: ReturnType<typeof diagnoseLiveKitConfig>) {
    super(message);
    this.name = "LiveKitConfigError";
    this.missing = diagnosis.missing;
    this.urlHostsMatch = diagnosis.urlHostsMatch;
  }
}

function roleCanPublish(role: UserRole): boolean {
  return role === "speaker";
}

export function participantIdentity(
  displayName: string,
  role: UserRole,
): string {
  const slug = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  return `${role}-${slug || "guest"}-${Date.now().toString(36)}`;
}

/**
 * Mint a LiveKit access token for room join.
 * Listeners subscribe-only; speakers get canPublish for mic.
 *
 * Throws LiveKitConfigError for partial / host-mismatch env (never mints
 * with an empty secret). Returns mock when all LiveKit env is unset.
 */
export async function mintJoinToken(
  env: LiveKitEnv,
  request: JoinTokenRequest & { identity?: string },
  captions: CaptionsEnv = readCaptionsEnvFromProcess(),
): Promise<TokenResult> {
  const identity =
    request.identity || participantIdentity(request.displayName, request.role);
  const canPublish = roleCanPublish(request.role);
  const diagnosis = diagnoseLiveKitConfig(env);
  const captionsStatus = diagnoseCaptionsConfig(env, captions);

  // Partial config (e.g. public URL only, or missing secret) — do not mint.
  if (!isLiveKitServerConfigured(env)) {
    const anyLiveKitEnv = Boolean(
      env.url || env.publicUrl || env.apiKey || env.apiSecret,
    );
    if (anyLiveKitEnv) {
      throw new LiveKitConfigError(
        `LiveKit env incomplete (missing ${diagnosis.missing.join(", ") || "credentials"}). Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET from the same Cloud project.`,
        diagnosis,
      );
    }
    return {
      token: null,
      url: null,
      roomName: request.roomId,
      identity,
      canPublish,
      mock: true,
    };
  }

  if (diagnosis.mode === "misconfig" && diagnosis.urlHostsMatch === false) {
    throw new LiveKitConfigError(
      `LIVEKIT_URL host (${diagnosis.serverUrlHost}) does not match NEXT_PUBLIC_LIVEKIT_URL host (${diagnosis.publicUrlHost}). Both must be the same LiveKit Cloud project.`,
      diagnosis,
    );
  }

  // Refuse empty/whitespace credentials even if somehow present.
  if (!env.apiKey || !env.apiSecret) {
    throw new LiveKitConfigError(
      "LIVEKIT_API_KEY and LIVEKIT_API_SECRET are required to mint tokens.",
      diagnosis,
    );
  }

  const at = new AccessToken(env.apiKey, env.apiSecret, {
    identity,
    name: request.displayName,
    ttl: "2h",
    metadata: JSON.stringify({ role: request.role }),
  });

  at.addGrant({
    roomJoin: true,
    room: request.roomId,
    canSubscribe: true,
    canPublish,
    canPublishData: canPublish,
    canUpdateOwnMetadata: true,
  });

  // Dispatch captions agent when the room is first created (token path).
  // Token route also calls AgentDispatchClient for existing rooms.
  if (captionsStatus.mode === "enabled" && captionsStatus.agentName) {
    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName: captionsStatus.agentName,
          metadata: JSON.stringify({
            purpose: "live-captions",
            sttModel: captions.sttModel,
            sttLanguage: captions.sttLanguage,
            ephemeral: true,
          }),
        }),
      ],
    });
  }

  const token = await at.toJwt();
  return {
    token,
    url: liveKitWsUrl(env),
    roomName: request.roomId,
    identity,
    canPublish,
    mock: false,
  };
}
