import type { JoinTokenRequest } from "@audlyo/shared";
import {
  isLiveKitServerConfigured,
  type LiveKitEnv,
} from "./env";
import { mintJoinToken } from "./tokens";
import { muteParticipantTrack, setParticipantPublish } from "./room-service";

export interface RoomConnection {
  roomId: string;
  displayName: string;
  role: JoinTokenRequest["role"];
  identity: string;
  connected: boolean;
  /** True when running against the mock (no LiveKit keys). */
  mock: boolean;
  token?: string;
  url?: string;
  canPublish: boolean;
}

export interface LiveKitClient {
  readonly mode: "mock" | "livekit";
  isConfigured(): boolean;
  connect(request: JoinTokenRequest): Promise<RoomConnection>;
  disconnect(roomId: string): Promise<void>;
  setMicEnabled(enabled: boolean): Promise<void>;
  setSpeakerMuted(speakerId: string, muted: boolean): Promise<void>;
  /** Host grants publish rights to an approved speaker identity. */
  grantPublish(roomId: string, identity: string): Promise<void>;
  revokePublish(roomId: string, identity: string): Promise<void>;
}

/**
 * Mock LiveKit client used when LIVEKIT_* env vars are unset.
 */
export class MockLiveKitClient implements LiveKitClient {
  readonly mode = "mock" as const;
  private connections = new Map<string, RoomConnection>();
  private micEnabled = false;

  isConfigured(): boolean {
    return false;
  }

  async connect(request: JoinTokenRequest): Promise<RoomConnection> {
    const minted = await mintJoinToken({}, request);
    const connection: RoomConnection = {
      roomId: request.roomId,
      displayName: request.displayName,
      role: request.role,
      identity: minted.identity,
      connected: true,
      mock: true,
      canPublish: minted.canPublish,
    };
    this.connections.set(request.roomId, connection);
    return connection;
  }

  async disconnect(roomId: string): Promise<void> {
    this.connections.delete(roomId);
  }

  async setMicEnabled(enabled: boolean): Promise<void> {
    this.micEnabled = enabled;
  }

  async setSpeakerMuted(_speakerId: string, _muted: boolean): Promise<void> {
    // UI owns mute state in mock mode.
  }

  async grantPublish(_roomId: string, _identity: string): Promise<void> {
    // No-op mock.
  }

  async revokePublish(_roomId: string, _identity: string): Promise<void> {
    // No-op mock.
  }

  getMicEnabled(): boolean {
    return this.micEnabled;
  }
}

/**
 * Server-side LiveKit Cloud helper (token mint + RoomService).
 * Browser media attach happens in apps/web via livekit-client + /api/livekit/*.
 */
export class LiveKitCloudClient implements LiveKitClient {
  readonly mode = "livekit" as const;
  private connections = new Map<string, RoomConnection>();

  constructor(private readonly env: LiveKitEnv) {}

  isConfigured(): boolean {
    return isLiveKitServerConfigured(this.env);
  }

  async connect(request: JoinTokenRequest): Promise<RoomConnection> {
    const minted = await mintJoinToken(this.env, request);
    if (minted.mock || !minted.token || !minted.url) {
      throw new Error("LiveKit Cloud client configured but token mint failed.");
    }
    const connection: RoomConnection = {
      roomId: request.roomId,
      displayName: request.displayName,
      role: request.role,
      identity: minted.identity,
      connected: true,
      mock: false,
      token: minted.token,
      url: minted.url,
      canPublish: minted.canPublish,
    };
    this.connections.set(request.roomId, connection);
    return connection;
  }

  async disconnect(roomId: string): Promise<void> {
    this.connections.delete(roomId);
  }

  async setMicEnabled(_enabled: boolean): Promise<void> {
    // Browser LocalParticipant.setMicrophoneEnabled handles this client-side.
  }

  async setSpeakerMuted(speakerId: string, muted: boolean): Promise<void> {
    // Prefer an active room connection; speakerId may be LiveKit identity.
    const roomId = [...this.connections.keys()][0];
    if (!roomId) return;
    await muteParticipantTrack(this.env, roomId, speakerId, muted);
  }

  async grantPublish(roomId: string, identity: string): Promise<void> {
    const result = await setParticipantPublish(
      this.env,
      roomId,
      identity,
      true,
    );
    if (!result.ok) throw new Error(result.message || "grantPublish failed");
  }

  async revokePublish(roomId: string, identity: string): Promise<void> {
    const result = await setParticipantPublish(
      this.env,
      roomId,
      identity,
      false,
    );
    if (!result.ok) throw new Error(result.message || "revokePublish failed");
  }
}

export function createLiveKitClient(env: LiveKitEnv = {}): LiveKitClient {
  if (isLiveKitServerConfigured(env)) {
    return new LiveKitCloudClient(env);
  }
  return new MockLiveKitClient();
}
