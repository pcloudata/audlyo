import { AccessToken } from "livekit-server-sdk";
import type { JoinTokenRequest, UserRole } from "@audlyo/shared";
import {
  isLiveKitServerConfigured,
  liveKitWsUrl,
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
 */
export async function mintJoinToken(
  env: LiveKitEnv,
  request: JoinTokenRequest & { identity?: string },
): Promise<TokenResult> {
  const identity =
    request.identity || participantIdentity(request.displayName, request.role);
  const canPublish = roleCanPublish(request.role);

  if (!isLiveKitServerConfigured(env)) {
    return {
      token: null,
      url: null,
      roomName: request.roomId,
      identity,
      canPublish,
      mock: true,
    };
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
