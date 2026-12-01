import type { JoinTokenRequest } from "@audlyo/shared";

export interface RoomConnection {
  roomId: string;
  displayName: string;
  role: JoinTokenRequest["role"];
  connected: boolean;
  /** True when running against the mock (no LiveKit keys). */
  mock: boolean;
}

export interface LiveKitClient {
  readonly mode: "mock" | "livekit";
  isConfigured(): boolean;
  connect(request: JoinTokenRequest): Promise<RoomConnection>;
  disconnect(roomId: string): Promise<void>;
  setMicEnabled(enabled: boolean): Promise<void>;
  setSpeakerMuted(speakerId: string, muted: boolean): Promise<void>;
}

export interface LiveKitEnv {
  url?: string;
  apiKey?: string;
  apiSecret?: string;
  publicUrl?: string;
}

function hasKeys(env: LiveKitEnv): boolean {
  return Boolean(
    (env.url || env.publicUrl) && env.apiKey && env.apiSecret,
  );
}

/**
 * Mock LiveKit client used when LIVEKIT_* env vars are unset.
 * Structure mirrors a real integration so swapping in livekit-server-sdk later is local.
 */
export class MockLiveKitClient implements LiveKitClient {
  readonly mode = "mock" as const;
  private connections = new Map<string, RoomConnection>();
  private micEnabled = false;

  isConfigured(): boolean {
    return false;
  }

  async connect(request: JoinTokenRequest): Promise<RoomConnection> {
    const connection: RoomConnection = {
      roomId: request.roomId,
      displayName: request.displayName,
      role: request.role,
      connected: true,
      mock: true,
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
    // No-op in mock; UI owns mute state until LiveKit is wired.
  }

  getMicEnabled(): boolean {
    return this.micEnabled;
  }
}

/**
 * Placeholder for a real LiveKit Cloud client.
 * Throws until keys are provided and a concrete SDK adapter is implemented.
 */
export class LiveKitCloudClient implements LiveKitClient {
  readonly mode = "livekit" as const;

  constructor(private readonly env: LiveKitEnv) {}

  isConfigured(): boolean {
    return hasKeys(this.env);
  }

  async connect(_request: JoinTokenRequest): Promise<RoomConnection> {
    throw new Error(
      "LiveKit Cloud client is configured but the SDK adapter is not implemented yet. Use MockLiveKitClient until token minting + room join land.",
    );
  }

  async disconnect(_roomId: string): Promise<void> {
    throw new Error("LiveKit Cloud disconnect not implemented yet.");
  }

  async setMicEnabled(_enabled: boolean): Promise<void> {
    throw new Error("LiveKit Cloud mic control not implemented yet.");
  }

  async setSpeakerMuted(_speakerId: string, _muted: boolean): Promise<void> {
    throw new Error("LiveKit Cloud mute not implemented yet.");
  }
}

export function createLiveKitClient(env: LiveKitEnv = {}): LiveKitClient {
  if (hasKeys(env)) {
    return new LiveKitCloudClient(env);
  }
  return new MockLiveKitClient();
}
