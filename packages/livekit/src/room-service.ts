import { RoomServiceClient } from "livekit-server-sdk";
import {
  isLiveKitServerConfigured,
  liveKitHttpHost,
  type LiveKitEnv,
} from "./env";

export interface PublishGrantResult {
  ok: boolean;
  mock: boolean;
  roomId: string;
  identity: string;
  canPublish: boolean;
  message?: string;
}

function createRoomService(env: LiveKitEnv): RoomServiceClient | null {
  if (!isLiveKitServerConfigured(env)) return null;
  return new RoomServiceClient(
    liveKitHttpHost(env),
    env.apiKey!,
    env.apiSecret!,
  );
}

/**
 * Grant or revoke mic publish rights via LiveKit RoomService.
 * Structure for host-approved speakers; no-op mock when keys unset.
 */
export async function setParticipantPublish(
  env: LiveKitEnv,
  roomId: string,
  identity: string,
  canPublish: boolean,
): Promise<PublishGrantResult> {
  const svc = createRoomService(env);
  if (!svc) {
    return {
      ok: true,
      mock: true,
      roomId,
      identity,
      canPublish,
      message: "Mock: publish grant applied locally (LiveKit keys unset).",
    };
  }

  try {
    await svc.updateParticipant(roomId, identity, {
      permission: {
        canSubscribe: true,
        canPublish,
        canPublishData: canPublish,
      },
    });
    return {
      ok: true,
      mock: false,
      roomId,
      identity,
      canPublish,
      message: canPublish
        ? "Publish granted via RoomService."
        : "Publish revoked via RoomService.",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      mock: false,
      roomId,
      identity,
      canPublish,
      message,
    };
  }
}

export async function muteParticipantTrack(
  env: LiveKitEnv,
  roomId: string,
  identity: string,
  muted: boolean,
): Promise<PublishGrantResult> {
  const svc = createRoomService(env);
  if (!svc) {
    return {
      ok: true,
      mock: true,
      roomId,
      identity,
      canPublish: !muted,
      message: "Mock: mute applied locally (LiveKit keys unset).",
    };
  }

  try {
    // Force-mute by revoking publish when host mutes; restore when unmuted.
    await svc.updateParticipant(roomId, identity, {
      permission: {
        canSubscribe: true,
        canPublish: !muted,
        canPublishData: !muted,
      },
    });
    return {
      ok: true,
      mock: false,
      roomId,
      identity,
      canPublish: !muted,
      message: muted ? "Force-muted via RoomService." : "Unmuted via RoomService.",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      mock: false,
      roomId,
      identity,
      canPublish: !muted,
      message,
    };
  }
}
