"use client";

import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteParticipant,
  type Participant,
} from "livekit-client";
import type { UserRole } from "@audlyo/shared";

export type LiveKitConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "disconnected"
  | "error"
  | "mock";

/** Honest audience row derived from LiveKit (no demo filler names). */
export interface LiveKitAudienceMember {
  identity: string;
  name: string;
  initials: string;
  isLocal: boolean;
}

export interface LiveKitSession {
  room: Room | null;
  state: LiveKitConnectionState;
  identity: string | null;
  mock: boolean;
  canPublish: boolean;
  error: string | null;
  remoteAudioCount: number;
  /** Connected participants (local + remote), when LiveKit room is live. */
  participants: LiveKitAudienceMember[];
  /** room.numParticipants when connected; otherwise 0. */
  participantCount: number;
}

export interface TokenApiResponse {
  token: string | null;
  url: string | null;
  roomName: string;
  identity: string;
  canPublish: boolean;
  mock: boolean;
  captions?: {
    enabled: boolean;
    agentName: string | null;
    dispatch: {
      ok: boolean;
      skipped: boolean;
      alreadyPresent: boolean;
      message?: string;
    } | null;
  };
}

/** Ephemeral caption segment from LiveKit `lk.transcription` text streams. */
export interface LiveKitCaptionEvent {
  identity: string;
  name: string;
  text: string;
  isFinal: boolean;
  segmentId: string;
  trackId: string | null;
}

const TRANSCRIPTION_TOPIC = "lk.transcription";

function attrFlag(
  attributes: Record<string, string> | undefined,
  key: string,
): boolean {
  if (!attributes) return false;
  const v = attributes[key];
  return v === "true" || v === "1" || (v as unknown) === true;
}

function attachRemoteAudio(
  track: RemoteTrack,
  participant: RemoteParticipant,
  container: HTMLElement,
) {
  if (track.kind !== Track.Kind.Audio) return;
  const el = track.attach();
  el.dataset.participant = participant.identity;
  el.autoplay = true;
  container.appendChild(el);
}

function initialsFromName(name: string, identity: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return identity.slice(0, 2).toUpperCase() || "?";
}

function mapParticipant(p: Participant, isLocal: boolean): LiveKitAudienceMember {
  const name = (p.name || p.identity || "Listener").trim();
  return {
    identity: p.identity,
    name,
    initials: initialsFromName(name, p.identity),
    isLocal,
  };
}

function collectParticipants(room: Room): LiveKitAudienceMember[] {
  const list: LiveKitAudienceMember[] = [
    mapParticipant(room.localParticipant, true),
  ];
  room.remoteParticipants.forEach((p) => {
    list.push(mapParticipant(p, false));
  });
  return list;
}

function emptySessionExtras(): Pick<
  LiveKitSession,
  "participants" | "participantCount"
> {
  return { participants: [], participantCount: 0 };
}

/**
 * Connect to a LiveKit room via /api/livekit/token.
 * Falls back to mock session when server reports mock / keys unset.
 */
function ensureAudioContainer(existing?: HTMLElement | null): HTMLElement {
  if (existing) return existing;
  const id = "audlyo-livekit-audio";
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement("div");
    el.id = id;
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
    document.body.appendChild(el);
  }
  return el;
}

export async function connectLiveKitRoom(options: {
  roomId: string;
  displayName: string;
  role: UserRole;
  identity?: string;
  audioContainer?: HTMLElement | null;
  onState?: (session: LiveKitSession) => void;
  /** Live captions from Inference STT agent (`lk.transcription`). */
  onCaption?: (event: LiveKitCaptionEvent) => void;
}): Promise<{
  session: LiveKitSession;
  room: Room | null;
  disconnect: () => Promise<void>;
  setMicEnabled: (enabled: boolean) => Promise<void>;
  captionsEnabled: boolean;
}> {
  const emit = (session: LiveKitSession) => options.onState?.(session);
  const audioContainer = ensureAudioContainer(options.audioContainer);

  const res = await fetch("/api/livekit/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId: options.roomId,
      displayName: options.displayName,
      role: options.role,
      identity: options.identity,
    }),
  });

  if (!res.ok) {
    let message = `Token API ${res.status}`;
    try {
      const errBody = (await res.json()) as {
        error?: string;
        code?: string;
        missing?: string[];
      };
      if (errBody.error) {
        message = errBody.error;
      } else if (errBody.code) {
        message = `${errBody.code}: ${message}`;
      }
    } catch {
      // non-JSON error body
    }
    const session: LiveKitSession = {
      room: null,
      state: "error",
      identity: null,
      mock: false,
      canPublish: false,
      error: message,
      remoteAudioCount: 0,
      ...emptySessionExtras(),
    };
    emit(session);
    return {
      session,
      room: null,
      disconnect: async () => undefined,
      setMicEnabled: async () => undefined,
      captionsEnabled: false,
    };
  }

  const payload = (await res.json()) as TokenApiResponse;
  const captionsEnabled = Boolean(payload.captions?.enabled);

  if (payload.mock || !payload.token || !payload.url) {
    const session: LiveKitSession = {
      room: null,
      state: "mock",
      identity: payload.identity,
      mock: true,
      canPublish: payload.canPublish,
      error: null,
      remoteAudioCount: 0,
      ...emptySessionExtras(),
    };
    emit(session);
    return {
      session,
      room: null,
      disconnect: async () => undefined,
      setMicEnabled: async () => undefined,
      captionsEnabled: false,
    };
  }

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    // Audio-only smoke — no video/recording
    videoCaptureDefaults: undefined,
  });

  let remoteAudioCount = 0;

  const buildSession = (
    state: LiveKitConnectionState,
    error: string | null = null,
  ): LiveKitSession => {
    const connected = state === "connected";
    const participants = connected ? collectParticipants(room) : [];
    return {
      room,
      state,
      identity: payload.identity,
      mock: false,
      canPublish: payload.canPublish,
      error,
      remoteAudioCount,
      participants,
      participantCount: connected
        ? room.numParticipants || participants.length
        : 0,
    };
  };

  const emitRoster = () => {
    if (room.state === "connected") {
      emit(buildSession("connected"));
    }
  };

  emit(buildSession("connecting"));

  room.on(
    RoomEvent.TrackSubscribed,
    (
      track: RemoteTrack,
      _publication: RemoteTrackPublication,
      participant: RemoteParticipant,
    ) => {
      if (track.kind === Track.Kind.Audio) {
        attachRemoteAudio(track, participant, audioContainer);
        remoteAudioCount += 1;
        emit(buildSession("connected"));
      }
    },
  );

  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    track.detach().forEach((el) => el.remove());
    if (track.kind === Track.Kind.Audio) {
      remoteAudioCount = Math.max(0, remoteAudioCount - 1);
      emit(buildSession("connected"));
    }
  });

  room.on(RoomEvent.ParticipantConnected, () => emitRoster());
  room.on(RoomEvent.ParticipantDisconnected, () => emitRoster());
  room.on(RoomEvent.ParticipantMetadataChanged, () => emitRoster());
  room.on(RoomEvent.ParticipantNameChanged, () => emitRoster());

  room.on(RoomEvent.Disconnected, () => {
    emit(buildSession("disconnected"));
  });

  if (options.onCaption) {
    room.registerTextStreamHandler(
      TRANSCRIPTION_TOPIC,
      (reader, participantInfo) => {
        void (async () => {
          try {
            const text = await reader.readAll();
            if (!text?.trim()) return;
            const attrs = reader.info.attributes as
              | Record<string, string>
              | undefined;
            const identity = participantInfo.identity;
            const remote = room.getParticipantByIdentity(identity);
            const name = (
              remote?.name ||
              identity ||
              "Speaker"
            ).trim();
            options.onCaption?.({
              identity,
              name,
              text: text.trim(),
              isFinal: attrFlag(attrs, "lk.transcription_final"),
              segmentId:
                attrs?.["lk.segment_id"] ||
                reader.info.id ||
                `seg-${Date.now()}`,
              trackId: attrs?.["lk.transcribed_track_id"] || null,
            });
          } catch {
            // Stream aborted on reconnect / sender cancel — ignore.
          }
        })();
      },
    );
  }

  try {
    await room.connect(payload.url, payload.token);
    // Listeners start muted; speakers may enable mic after host grant.
    await room.localParticipant.setMicrophoneEnabled(false);
    emit(buildSession("connected"));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    emit(buildSession("error", message));
    await room.disconnect();
    return {
      session: buildSession("error", message),
      room: null,
      disconnect: async () => undefined,
      setMicEnabled: async () => undefined,
      captionsEnabled,
    };
  }

  return {
    session: buildSession("connected"),
    room,
    disconnect: async () => {
      audioContainer.querySelectorAll("audio").forEach((el) => el.remove());
      await room.disconnect();
    },
    setMicEnabled: async (enabled: boolean) => {
      await room.localParticipant.setMicrophoneEnabled(enabled);
    },
    captionsEnabled,
  };
}

export async function grantPublishViaApi(
  roomId: string,
  identity: string,
  canPublish = true,
): Promise<{ ok: boolean; mock: boolean; message?: string }> {
  const res = await fetch("/api/livekit/grant-publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, identity, canPublish }),
  });
  return res.json();
}
