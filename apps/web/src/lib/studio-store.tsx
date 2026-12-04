"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  CoreHostCreateSessionInput,
  LiveCaption,
  LiveRoom,
  ProposeSessionInput,
  TimezoneMode,
  UpcomingSession,
  UserRole,
} from "@audlyo/shared";
import { INITIAL_LIVE_ROOMS, INITIAL_UPCOMING } from "./data";
import {
  buildRoomShareUrl,
  readRoomQueryParam,
  shareOrCopyUrl,
} from "./share";
import {
  connectLiveKitRoom,
  grantPublishViaApi,
  type LiveKitAudienceMember,
  type LiveKitCaptionEvent,
  type LiveKitConnectionState,
} from "./livekit-room";
import { upcomingSessionToLiveRoom } from "./session-map";
import {
  markRemindedLocal,
  mergeRemindedFlags,
  readRemindEmail,
  writeRemindEmail,
} from "./remind-storage";
import {
  approveSessionApi,
  clearReminderApi,
  createCoreHostSessionApi,
  fetchDiscoverySessions,
  fetchHostSession,
  fetchSupabaseStatus,
  proposeSessionApi,
  requestHostMagicLinkApi,
  setReminderApi,
  signOutHostApi,
  type HostSessionPayload,
} from "./sessions-api";
import { cloneRooms, getInitials } from "./utils";

type SubView = "discovery" | "room";

interface StudioState {
  timezoneMode: TimezoneMode;
  rooms: LiveRoom[];
  upcoming: UpcomingSession[];
  subView: SubView;
  activeRoomId: string;
  categoryFilter: string;
  dayFilter: string;
  userName: string;
  userInitials: string;
  pendingJoinRoomId: string | null;
  audioMuted: boolean;
  userRoleByRoom: Record<string, UserRole>;
  userMicMuted: boolean;
  hostDemoMode: boolean;
  transcriptAutoScroll: boolean;
  transcriptShowTimestamps: boolean;
  transcriptSearch: string;
  liveCaptionByRoom: Record<string, LiveCaption>;
  showSpeakDrawer: boolean;
  speakTargetTitle: string;
  showProposeModal: boolean;
  toastMessage: string | null;
  livekitMode: "mock" | "livekit" | "misconfig";
  livekitState: LiveKitConnectionState;
  livekitIdentity: string | null;
  livekitCanPublish: boolean;
  /** LiveKit roster for the active room (empty when mock / disconnected). */
  livekitParticipants: LiveKitAudienceMember[];
  livekitParticipantCount: number;
  /**
   * Live captions (LiveKit Inference + Deepgram Nova-3) enablement.
   * unset = demo/idle fallback; enabled = expect lk.transcription streams;
   * misconfig = flag on but LiveKit incomplete.
   */
  captionsMode: "unset" | "enabled" | "misconfig";
  captionsAgentName: string | null;
  captionsReason: string | null;
  /** True when the connected room session requested live captions dispatch. */
  liveCaptionsActive: boolean;
  supabaseMode: "mock" | "supabase";
  /** True after a successful Supabase discovery read (incl. 0 rows). */
  discoveryFromSupabase: boolean;
  /** Listener email for Remind Me (localStorage). */
  remindEmail: string;
  /** Session waiting on email prompt before set-reminder. */
  pendingRemindSessionId: string | null;
  remindBusyId: string | null;
  /** Magic-link host session (null when signed out). */
  hostSession: HostSessionPayload | null;
  hostAuthLoading: boolean;
}

interface StudioActions {
  toggleTimezone: () => void;
  setCategoryFilter: (cat: string) => void;
  setDayFilter: (day: string) => void;
  initiateJoinRoom: (roomId: string) => void;
  submitListenerJoin: (name: string, consented: boolean) => void;
  closeJoinModal: () => void;
  backToSchedule: () => void;
  toggleAudioMute: () => void;
  toggleUserMic: () => void;
  openSpeakDrawer: (sessionTitle?: string) => void;
  closeSpeakDrawer: () => void;
  submitSpeakerRequest: (input: {
    name: string;
    email: string;
    profileUrl: string;
    pitch: string;
  }) => void;
  toggleHostDemo: () => void;
  approveRequest: (roomId: string, reqId: string) => void;
  declineRequest: (roomId: string, reqId: string) => void;
  toggleSpeakerMuteByHost: (roomId: string, speakerId: string) => void;
  demoteSelfToListener: (roomId: string) => void;
  toggleTranscriptAutoScroll: () => void;
  toggleTranscriptTimestamps: () => void;
  setTranscriptSearch: (val: string) => void;
  copyTranscript: (roomId: string) => Promise<void>;
  submitUserSpokenLine: (roomId: string, text: string) => void;
  toggleRemind: (upId: string) => Promise<void>;
  cancelRemindEmailPrompt: () => void;
  confirmRemindEmail: (email: string) => Promise<void>;
  openProposeModal: () => void;
  closeProposeModal: () => void;
  submitProposeSession: (input: ProposeSessionInput) => Promise<void>;
  submitCoreHostSession: (
    input: CoreHostCreateSessionInput,
  ) => Promise<void>;
  approvePendingSession: (
    sessionId: string,
    asLive?: boolean,
  ) => Promise<void>;
  requestHostMagicLink: (email: string) => Promise<void>;
  refreshHostSession: () => Promise<void>;
  signOutHost: () => Promise<void>;
  refreshDiscovery: () => Promise<void>;
  shareRoom: (roomId: string) => Promise<void>;
  showToast: (msg: string) => void;
  getActiveRoom: () => LiveRoom | null;
  getUserRole: (roomId: string) => UserRole;
  getTotalListeners: () => number;
}

type StudioContextValue = StudioState & StudioActions;

const StudioContext = createContext<StudioContextValue | null>(null);

function startNextStreamingUtterance(
  room: LiveRoom,
  captions: Record<string, LiveCaption>,
): Record<string, LiveCaption> {
  if (!room.scriptQueue.length) return captions;
  const item = room.scriptQueue[room.scriptCursor % room.scriptQueue.length];
  room.scriptCursor += 1;

  const all = [room.host, ...room.speakers];
  const speaker = all.find((p) => p.id === item.speakerId) || room.host;
  speaker.isMuted = false;
  all.forEach((p) => {
    p.isSpeaking = p.id === speaker.id;
  });

  const words = item.text.split(" ");
  return {
    ...captions,
    [room.id]: {
      speakerId: speaker.id,
      speakerName: speaker.name,
      role: speaker.id === room.host.id ? "Host" : "Speaker",
      initials: speaker.initials,
      color: speaker.color,
      words,
      wordIndex: 2,
      visibleText: words.slice(0, 2).join(" "),
    },
  };
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const [timezoneMode, setTimezoneMode] = useState<TimezoneMode>("LOCAL");
  // Start empty; seed fillers only when Supabase is unset/unreachable or discovery fails.
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingSession[]>([]);
  const [supabaseMode, setSupabaseMode] = useState<"mock" | "supabase">(
    "mock",
  );
  const [discoveryFromSupabase, setDiscoveryFromSupabase] = useState(false);
  const [remindEmail, setRemindEmail] = useState(() =>
    typeof window === "undefined" ? "" : readRemindEmail(),
  );
  const [pendingRemindSessionId, setPendingRemindSessionId] = useState<
    string | null
  >(null);
  const [remindBusyId, setRemindBusyId] = useState<string | null>(null);
  const remindEmailRef = useRef(remindEmail);
  remindEmailRef.current = remindEmail;
  const [hostSession, setHostSession] = useState<HostSessionPayload | null>(
    null,
  );
  const [hostAuthLoading, setHostAuthLoading] = useState(true);
  const [subView, setSubView] = useState<SubView>("discovery");
  const [activeRoomId, setActiveRoomId] = useState("room-scaling-2026");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dayFilter, setDayFilter] = useState("All");
  const [userName, setUserName] = useState("");
  const [userInitials, setUserInitials] = useState("");
  const [pendingJoinRoomId, setPendingJoinRoomId] = useState<string | null>(
    null,
  );
  const [audioMuted, setAudioMuted] = useState(false);
  const [userRoleByRoom, setUserRoleByRoom] = useState<Record<string, UserRole>>(
    {},
  );
  const [userMicMuted, setUserMicMuted] = useState(false);
  const [hostDemoMode, setHostDemoMode] = useState(false);
  const [transcriptAutoScroll, setTranscriptAutoScroll] = useState(true);
  const [transcriptShowTimestamps, setTranscriptShowTimestamps] =
    useState(true);
  const [transcriptSearch, setTranscriptSearch] = useState("");
  const [liveCaptionByRoom, setLiveCaptionByRoom] = useState<
    Record<string, LiveCaption>
  >({});
  const [showSpeakDrawer, setShowSpeakDrawer] = useState(false);
  const [speakTargetTitle, setSpeakTargetTitle] = useState("");
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [livekitMode, setLivekitMode] = useState<
    "mock" | "livekit" | "misconfig"
  >("mock");
  const [livekitState, setLivekitState] =
    useState<LiveKitConnectionState>("idle");
  const [livekitIdentity, setLivekitIdentity] = useState<string | null>(null);
  const [livekitCanPublish, setLivekitCanPublish] = useState(false);
  const [livekitParticipants, setLivekitParticipants] = useState<
    LiveKitAudienceMember[]
  >([]);
  const [livekitParticipantCount, setLivekitParticipantCount] = useState(0);
  const [captionsMode, setCaptionsMode] = useState<
    "unset" | "enabled" | "misconfig"
  >("unset");
  const [captionsAgentName, setCaptionsAgentName] = useState<string | null>(
    null,
  );
  const [captionsReason, setCaptionsReason] = useState<string | null>(null);
  const [liveCaptionsActive, setLiveCaptionsActive] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roomsRef = useRef(rooms);
  const captionsRef = useRef(liveCaptionByRoom);
  const captionsModeRef = useRef(captionsMode);
  const livekitDisconnectRef = useRef<(() => Promise<void>) | null>(null);
  const livekitSetMicRef = useRef<
    ((enabled: boolean) => Promise<void>) | null
  >(null);
  const livekitIdentityByRoom = useRef<Record<string, string>>({});
  const roomDeepLinkHandledRef = useRef(false);
  roomsRef.current = rooms;
  captionsRef.current = liveCaptionByRoom;
  captionsModeRef.current = captionsMode;

  const pickActiveRoomId = useCallback((candidates: LiveRoom[], prev: string) => {
    const wanted = readRoomQueryParam();
    if (wanted) {
      const fromQuery = candidates.find(
        (r) => r.id === wanted || r.slug === wanted,
      );
      if (fromQuery) return fromQuery.id;
    }
    if (prev && candidates.some((r) => r.id === prev)) return prev;
    return candidates[0]?.id || "";
  }, []);

  const applyDiscovery = useCallback(
    (mode: "mock" | "supabase", upcomingRows: UpcomingSession[], liveRows: UpcomingSession[]) => {
      setSupabaseMode(mode);
      const withLocalRemind = mergeRemindedFlags(upcomingRows);
      /**
       * Empty-vs-mock condition:
       * - Supabase client live AND discovery GET succeeds (incl. 0 rows) → no fillers;
       *   use API live/upcoming arrays as-is (empty → empty UI).
       * - Supabase unset/unreachable OR discovery GET fails → keep INITIAL_* seeds.
       */
      if (mode === "supabase") {
        setDiscoveryFromSupabase(true);
        setUpcoming(withLocalRemind);
        const nextRooms = liveRows.map((row, i) =>
          upcomingSessionToLiveRoom(row, i),
        );
        setRooms(nextRooms);
        roomsRef.current = nextRooms;
        setLiveCaptionByRoom({});
        captionsRef.current = {};
        if (nextRooms.length === 0) {
          setSubView("discovery");
          setActiveRoomId("");
        } else {
          setActiveRoomId((prev) => pickActiveRoomId(nextRooms, prev));
        }
        return;
      }
      setDiscoveryFromSupabase(false);
      const seedRooms = cloneRooms(INITIAL_LIVE_ROOMS);
      setRooms(seedRooms);
      roomsRef.current = seedRooms;
      const base =
        upcomingRows.length ? withLocalRemind : mergeRemindedFlags(cloneRooms(INITIAL_UPCOMING));
      setUpcoming(base);
      setActiveRoomId((prev) => pickActiveRoomId(seedRooms, prev));
    },
    [pickActiveRoomId],
  );

  const seedMockFillers = useCallback(() => {
    setDiscoveryFromSupabase(false);
    const seedRooms = cloneRooms(INITIAL_LIVE_ROOMS);
    setRooms(seedRooms);
    roomsRef.current = seedRooms;
    setUpcoming(mergeRemindedFlags(cloneRooms(INITIAL_UPCOMING)));
    setActiveRoomId((prev) => pickActiveRoomId(seedRooms, prev));
  }, [pickActiveRoomId]);

  const refreshDiscovery = useCallback(async () => {
    try {
      const email = remindEmailRef.current || undefined;
      const { mode, upcoming: rows, live } = await fetchDiscoverySessions(email);
      applyDiscovery(mode, rows, live);
    } catch {
      seedMockFillers();
    }
  }, [applyDiscovery, seedMockFillers]);

  const refreshHostSession = useCallback(async () => {
    setHostAuthLoading(true);
    try {
      const { authenticated, session } = await fetchHostSession();
      setHostSession(authenticated ? session : null);
      if (!authenticated || !session?.canHost) {
        setHostDemoMode(false);
      }
    } catch {
      setHostSession(null);
      setHostDemoMode(false);
    } finally {
      setHostAuthLoading(false);
    }
  }, []);

  // Probe LiveKit + captions + Supabase modes (never exposes secrets)
  useEffect(() => {
    void fetch("/api/livekit/status")
      .then((r) => r.json())
      .then(
        (data: {
          mode?: "mock" | "livekit" | "misconfig";
          captions?: {
            mode?: "unset" | "enabled" | "misconfig";
            agentName?: string | null;
            reason?: string | null;
          };
        }) => {
          if (
            data.mode === "livekit" ||
            data.mode === "mock" ||
            data.mode === "misconfig"
          ) {
            setLivekitMode(data.mode);
          }
          if (
            data.captions?.mode === "unset" ||
            data.captions?.mode === "enabled" ||
            data.captions?.mode === "misconfig"
          ) {
            setCaptionsMode(data.captions.mode);
            setCaptionsAgentName(data.captions.agentName ?? null);
            setCaptionsReason(data.captions.reason ?? null);
          }
        },
      )
      .catch(() => {
        setLivekitMode("mock");
        setCaptionsMode("unset");
        setCaptionsAgentName(null);
        setCaptionsReason(null);
      });

    void fetchSupabaseStatus()
      .then((s) => setSupabaseMode(s.mode))
      .catch(() => setSupabaseMode("mock"));

    void refreshDiscovery();
    void refreshHostSession();
  }, [refreshDiscovery, refreshHostSession]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(null), 3600);
  }, []);

  // Surface Auth callback query params once after redirect
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("authError");
    const authMock = params.get("authMock");
    if (!authError && !authMock) return;
    if (authError) showToast(authError);
    else if (authMock) showToast("Mock host session ready (Supabase unset).");
    params.delete("authError");
    params.delete("authMock");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", next);
    void refreshHostSession();
  }, [refreshHostSession, showToast]);

  // Honor ?room= share links once discovery has rooms: select room + open join gate.
  useEffect(() => {
    if (roomDeepLinkHandledRef.current) return;
    if (rooms.length === 0) return;
    const wanted = readRoomQueryParam();
    if (!wanted) {
      roomDeepLinkHandledRef.current = true;
      return;
    }
    const match = rooms.find((r) => r.id === wanted || r.slug === wanted);
    if (!match) {
      // Discovery finished without this room (e.g. empty Supabase calendar).
      roomDeepLinkHandledRef.current = true;
      return;
    }
    roomDeepLinkHandledRef.current = true;
    setActiveRoomId(match.id);
    if (!userName) {
      setPendingJoinRoomId(match.id);
    }
  }, [rooms, userName]);

  const getActiveRoom = useCallback((): LiveRoom | null => {
    return rooms.find((r) => r.id === activeRoomId) || rooms[0] || null;
  }, [rooms, activeRoomId]);

  const getUserRole = useCallback(
    (roomId: string): UserRole => userRoleByRoom[roomId] || "listener",
    [userRoleByRoom],
  );

  const getTotalListeners = useCallback(
    () => rooms.reduce((acc, r) => acc + r.listenersCount, 0),
    [rooms],
  );

  // Demo caption ticker — only when Inference captions are unset.
  // When LIVEKIT_CAPTIONS_ENABLED, Studio waits on real lk.transcription streams.
  useEffect(() => {
    if (captionsMode === "enabled") {
      setLiveCaptionByRoom({});
      captionsRef.current = {};
      return;
    }

    const nextRooms = cloneRooms(roomsRef.current);
    let captions: Record<string, LiveCaption> = {};
    nextRooms.forEach((room) => {
      captions = startNextStreamingUtterance(room, captions);
    });
    roomsRef.current = nextRooms;
    captionsRef.current = captions;
    setRooms(nextRooms);
    setLiveCaptionByRoom(captions);

    const id = setInterval(() => {
      if (captionsModeRef.current === "enabled") return;
      const next = cloneRooms(roomsRef.current);
      let nextCaptions = { ...captionsRef.current };
      let changed = false;

      next.forEach((room) => {
        const caption = nextCaptions[room.id];
        if (!caption) {
          nextCaptions = startNextStreamingUtterance(room, nextCaptions);
          changed = true;
          return;
        }
        if (caption.wordIndex < caption.words.length) {
          const wordIndex = Math.min(
            caption.words.length,
            caption.wordIndex + 3,
          );
          nextCaptions[room.id] = {
            ...caption,
            wordIndex,
            visibleText: caption.words.slice(0, wordIndex).join(" "),
          };
          changed = true;
          return;
        }

        const fullText = caption.words.join(" ");
        const last = room.transcript[room.transcript.length - 1];
        if (!last || last.text !== fullText) {
          room.transcript.push({
            id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            speakerId: caption.speakerId,
            speakerName: caption.speakerName,
            role: caption.role,
            initials: caption.initials,
            color: caption.color,
            utcTime: new Date().toISOString().slice(11, 19),
            text: fullText,
          });
          if (room.transcript.length > 40) room.transcript.shift();
        }
        const rest = { ...nextCaptions };
        delete rest[room.id];
        nextCaptions = startNextStreamingUtterance(room, rest);
        changed = true;
      });

      if (!changed) return;
      roomsRef.current = next;
      captionsRef.current = nextCaptions;
      setRooms(next);
      setLiveCaptionByRoom(nextCaptions);
    }, 950);

    return () => clearInterval(id);
  }, [captionsMode]);

  const applyLiveKitRoster = useCallback(
    (roomId: string, session: {
      state: LiveKitConnectionState;
      mock: boolean;
      participants: LiveKitAudienceMember[];
      participantCount: number;
      canPublish: boolean;
      identity: string | null;
    }) => {
      setLivekitParticipants(session.participants);
      setLivekitParticipantCount(session.participantCount);
      setLivekitCanPublish(session.canPublish);
      if (session.identity) {
        livekitIdentityByRoom.current[roomId] = session.identity;
      }
      if (
        session.state === "connected" &&
        !session.mock &&
        session.participantCount > 0
      ) {
        setRooms((prev) => {
          const next = prev.map((r) =>
            r.id === roomId
              ? { ...r, listenersCount: session.participantCount }
              : r,
          );
          roomsRef.current = next;
          return next;
        });
      }
    },
    [],
  );

  const applyLiveCaptionEvent = useCallback(
    (roomId: string, event: LiveKitCaptionEvent) => {
      const speakerName = event.name || event.identity;
      const initials = getInitials(speakerName);
      const color = "from-sky-500 to-indigo-600";
      const roleLabel = "Speaker";

      if (!event.isFinal) {
        const words = event.text.split(/\s+/).filter(Boolean);
        const streaming: LiveCaption = {
          speakerId: event.identity,
          speakerName,
          role: roleLabel,
          initials,
          color,
          words,
          wordIndex: words.length,
          visibleText: event.text,
        };
        setLiveCaptionByRoom((prev) => {
          const next = { ...prev, [roomId]: streaming };
          captionsRef.current = next;
          return next;
        });
        return;
      }

      const nowUtc = new Date().toISOString().slice(11, 19);
      setLiveCaptionByRoom((prev) => {
        const next = { ...prev };
        delete next[roomId];
        captionsRef.current = next;
        return next;
      });
      setRooms((prev) => {
        const next = prev.map((room) => {
          if (room.id !== roomId) return room;
          const last = room.transcript[room.transcript.length - 1];
          if (
            last &&
            last.speakerId === event.identity &&
            last.text === event.text
          ) {
            return room;
          }
          const transcript = [
            ...room.transcript,
            {
              id: `tr-live-${event.segmentId}-${Date.now().toString(36)}`,
              speakerId: event.identity,
              speakerName,
              role: roleLabel,
              initials,
              color,
              utcTime: nowUtc,
              text: event.text,
            },
          ];
          if (transcript.length > 40) transcript.splice(0, transcript.length - 40);
          return { ...room, transcript };
        });
        roomsRef.current = next;
        return next;
      });
    },
    [],
  );

  const enterRoomDirectly = useCallback(
    async (roomId: string, displayNameOverride?: string) => {
      setActiveRoomId(roomId);
      setSubView("room");
      setLivekitState("connecting");
      setLivekitParticipants([]);
      setLivekitParticipantCount(0);
      setLiveCaptionsActive(false);

      if (livekitDisconnectRef.current) {
        await livekitDisconnectRef.current();
        livekitDisconnectRef.current = null;
        livekitSetMicRef.current = null;
      }

      const name = displayNameOverride || userName || "Listener";
      const role = userRoleByRoom[roomId] || "listener";
      const existingIdentity = livekitIdentityByRoom.current[roomId];

      const handle = await connectLiveKitRoom({
        roomId,
        displayName: name,
        role: role === "pending" ? "listener" : role,
        identity: existingIdentity,
        onState: (session) => {
          setLivekitState(session.state);
          setLivekitIdentity(session.identity);
          applyLiveKitRoster(roomId, session);
          if (session.mock) setLivekitMode("mock");
          else if (session.state === "connected") setLivekitMode("livekit");
        },
        onCaption: (event) => applyLiveCaptionEvent(roomId, event),
      });

      livekitDisconnectRef.current = handle.disconnect;
      livekitSetMicRef.current = handle.setMicEnabled;
      setLivekitState(handle.session.state);
      setLivekitIdentity(handle.session.identity);
      applyLiveKitRoster(roomId, handle.session);
      setLiveCaptionsActive(handle.captionsEnabled);

      if (handle.session.state === "error" && handle.session.error) {
        showToast(`LiveKit: ${handle.session.error}`);
      } else if (
        handle.session.state === "connected" &&
        !handle.session.mock
      ) {
        showToast(
          handle.captionsEnabled
            ? "Connected to LiveKit — live captions on"
            : "Connected to LiveKit room (audio SFU)",
        );
      }
    },
    [
      userName,
      userRoleByRoom,
      showToast,
      applyLiveKitRoster,
      applyLiveCaptionEvent,
    ],
  );

  const initiateJoinRoom = useCallback(
    (roomId: string) => {
      if (!userName) {
        setPendingJoinRoomId(roomId);
        return;
      }
      void enterRoomDirectly(roomId);
    },
    [userName, enterRoomDirectly],
  );

  const submitListenerJoin = useCallback(
    (name: string, consented: boolean) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      if (!consented) {
        showToast(
          "Please acknowledge the regional policy & community guidelines.",
        );
        return;
      }
      const initials = getInitials(trimmed);
      setUserName(trimmed);
      setUserInitials(initials);
      const targetRoom = pendingJoinRoomId || activeRoomId;
      setPendingJoinRoomId(null);
      // Do not invent listener counts. LiveKit roster updates listenersCount when connected.
      showToast(`Joined as ${trimmed} (Account-light session active)`);
      void enterRoomDirectly(targetRoom, trimmed);
    },
    [pendingJoinRoomId, activeRoomId, enterRoomDirectly, showToast],
  );

  const value: StudioContextValue = {
    timezoneMode,
    rooms,
    upcoming,
    subView,
    activeRoomId,
    categoryFilter,
    dayFilter,
    userName,
    userInitials,
    pendingJoinRoomId,
    audioMuted,
    userRoleByRoom,
    userMicMuted,
    hostDemoMode,
    transcriptAutoScroll,
    transcriptShowTimestamps,
    transcriptSearch,
    liveCaptionByRoom,
    showSpeakDrawer,
    speakTargetTitle,
    showProposeModal,
    toastMessage,
    livekitMode,
    livekitState,
    livekitIdentity,
    livekitCanPublish,
    livekitParticipants,
    livekitParticipantCount,
    captionsMode,
    captionsAgentName,
    captionsReason,
    liveCaptionsActive,
    supabaseMode,
    discoveryFromSupabase,
    remindEmail,
    pendingRemindSessionId,
    remindBusyId,
    hostSession,
    hostAuthLoading,
    toggleTimezone: () =>
      setTimezoneMode((m) => (m === "LOCAL" ? "UTC" : "LOCAL")),
    setCategoryFilter,
    setDayFilter,
    initiateJoinRoom,
    submitListenerJoin,
    closeJoinModal: () => setPendingJoinRoomId(null),
    backToSchedule: () => setSubView("discovery"),
    toggleAudioMute: () => {
      setAudioMuted((m) => {
        const next = !m;
        const root = document.getElementById("audlyo-livekit-audio");
        root?.querySelectorAll("audio").forEach((el) => {
          (el as HTMLAudioElement).muted = next;
        });
        return next;
      });
    },
    toggleUserMic: () => {
      // Do not imply a live publish when LiveKit has not granted canPublish.
      if (
        livekitMode === "livekit" &&
        livekitState === "connected" &&
        !livekitCanPublish
      ) {
        showToast(
          "Microphone publish is not granted yet. Raise your hand and wait for host approval.",
        );
        return;
      }
      setUserMicMuted((m) => {
        const next = !m;
        void livekitSetMicRef.current?.(!next);
        return next;
      });
    },
    openSpeakDrawer: (sessionTitle = "") => {
      const room = getActiveRoom();
      setSpeakTargetTitle(sessionTitle || room?.title || "Upcoming session");
      setShowSpeakDrawer(true);
    },
    closeSpeakDrawer: () => setShowSpeakDrawer(false),
    submitSpeakerRequest: (input) => {
      const nameVal = (input.name || userName || "Guest Researcher").trim();
      let nextName = userName;
      let nextInitials = userInitials;
      if (!userName) {
        nextName = nameVal;
        nextInitials = getInitials(nameVal);
        setUserName(nextName);
        setUserInitials(nextInitials);
      }
      const room = getActiveRoom();
      if (room && (!speakTargetTitle || speakTargetTitle === room.title)) {
        setUserRoleByRoom((prev) => ({ ...prev, [room.id]: "pending" }));
        setRooms((prev) =>
          prev.map((r) => {
            if (r.id !== room.id) return r;
            return {
              ...r,
              pendingRequests: [
                {
                  id: `req-user-${Date.now()}`,
                  isCurrentUser: true,
                  name: nextName,
                  email: input.email || "speaker@domain.com",
                  profileUrl: input.profileUrl || "https://linkedin.com/in/speaker",
                  pitch:
                    input.pitch ||
                    "Would love to contribute a quick insight to this discussion.",
                },
                ...r.pendingRequests,
              ],
            };
          }),
        );
        showToast(
          "Hand raised! A signed-in host can open Host Controls to approve your mic.",
        );
      } else {
        showToast(`Speaker application submitted for "${speakTargetTitle}".`);
      }
      setShowSpeakDrawer(false);
    },
    toggleHostDemo: () => {
      if (!hostSession?.canHost) {
        showToast("Sign in with a host magic-link to open Host Controls.");
        return;
      }
      setHostDemoMode((v) => !v);
    },
    approveRequest: (roomId, reqId) => {
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;
          const idx = room.pendingRequests.findIndex((r) => r.id === reqId);
          if (idx === -1) return room;
          const req = room.pendingRequests[idx];
          const pendingRequests = room.pendingRequests.filter(
            (r) => r.id !== reqId,
          );
          if (req.isCurrentUser) {
            setUserRoleByRoom((roles) => ({ ...roles, [roomId]: "speaker" }));
            setUserMicMuted(false);
            const identity =
              livekitIdentityByRoom.current[roomId] || livekitIdentity;
            if (identity) {
              void grantPublishViaApi(roomId, identity, true).then((result) => {
                setLivekitCanPublish(true);
                void livekitSetMicRef.current?.(true);
                showToast(
                  result.mock
                    ? "Promoted to Stage (mock publish grant)."
                    : "Promoted to Stage — LiveKit publish granted.",
                );
              });
            } else {
              showToast(
                "Promoted to Stage! Your microphone permission is now active.",
              );
            }
            return { ...room, pendingRequests };
          }
          showToast(`${req.name} promoted to Stage.`);
          return {
            ...room,
            pendingRequests,
            speakers: [
              ...room.speakers,
              {
                id: `sp-${Date.now()}`,
                name: req.name,
                role: "Guest Speaker",
                initials: getInitials(req.name),
                color: "from-fuchsia-500 to-purple-600",
                isSpeaking: false,
                isMuted: false,
                verified: true,
              },
            ],
          };
        }),
      );
    },
    declineRequest: (roomId, reqId) => {
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;
          const req = room.pendingRequests.find((r) => r.id === reqId);
          if (!req) return room;
          if (req.isCurrentUser) {
            setUserRoleByRoom((roles) => ({ ...roles, [roomId]: "listener" }));
          }
          showToast(`Declined request from ${req.name}.`);
          return {
            ...room,
            pendingRequests: room.pendingRequests.filter((r) => r.id !== reqId),
          };
        }),
      );
    },
    toggleSpeakerMuteByHost: (roomId, speakerId) => {
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;
          if (room.host.id === speakerId) {
            const isMuted = !room.host.isMuted;
            // Host self-mute is local UI; RoomService targets participant identities.
            return {
              ...room,
              host: {
                ...room.host,
                isMuted,
                isSpeaking: isMuted ? false : room.host.isSpeaking,
              },
            };
          }
          return {
            ...room,
            speakers: room.speakers.map((sp) => {
              if (sp.id !== speakerId) return sp;
              const isMuted = !sp.isMuted;
              // If this is the current user on stage, revoke/grant publish.
              const identity = livekitIdentityByRoom.current[roomId];
              if (identity && getUserRole(roomId) === "speaker") {
                void grantPublishViaApi(roomId, identity, !isMuted);
                if (isMuted) void livekitSetMicRef.current?.(false);
              }
              return {
                ...sp,
                isMuted,
                isSpeaking: isMuted ? false : sp.isSpeaking,
              };
            }),
          };
        }),
      );
    },
    demoteSelfToListener: (roomId) => {
      setUserRoleByRoom((prev) => ({ ...prev, [roomId]: "listener" }));
      setLivekitCanPublish(false);
      void livekitSetMicRef.current?.(false);
      const identity = livekitIdentityByRoom.current[roomId];
      if (identity) {
        void grantPublishViaApi(roomId, identity, false);
      }
      showToast("Returned to Audience as Listener.");
    },
    toggleTranscriptAutoScroll: () =>
      setTranscriptAutoScroll((v) => !v),
    toggleTranscriptTimestamps: () =>
      setTranscriptShowTimestamps((v) => !v),
    setTranscriptSearch,
    copyTranscript: async (roomId) => {
      const room = rooms.find((r) => r.id === roomId) || getActiveRoom();
      if (!room) {
        showToast("No active room transcript to copy.");
        return;
      }
      const lines = room.transcript.map(
        (t) =>
          `[${t.utcTime} UTC] ${t.speakerName} (${t.role}): ${t.text}`,
      );
      const full = `AUDLYO LIVE TRANSCRIPT — ${room.title}\n--------------------------------------------------\n${lines.join("\n\n")}`;
      try {
        await navigator.clipboard.writeText(full);
        showToast("Full session transcript copied to clipboard!");
      } catch {
        showToast("Unable to copy transcript.");
      }
    },
    shareRoom: async (roomId) => {
      const room = rooms.find((r) => r.id === roomId) || getActiveRoom();
      if (!room) {
        showToast("No room link yet — pick a live room first.");
        return;
      }
      const url = buildRoomShareUrl(room);
      if (!url) {
        showToast("No share link available yet.");
        return;
      }
      try {
        const result = await shareOrCopyUrl(url, room.title);
        showToast(
          result === "shared"
            ? "Room link shared."
            : "Room link copied to clipboard.",
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        showToast(
          err instanceof Error
            ? err.message
            : "Unable to share or copy the room link.",
        );
      }
    },
    submitUserSpokenLine: (roomId, text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const nowUtc = new Date().toISOString().slice(11, 19);
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== roomId) return room;
          return {
            ...room,
            transcript: [
              ...room.transcript,
              {
                id: `tr-user-${Date.now()}`,
                speakerId: "current-user",
                speakerName: userName || "You",
                role: "Speaker (You)",
                initials: userInitials || "YO",
                color: "from-emerald-500 to-teal-600",
                utcTime: nowUtc,
                text: trimmed,
              },
            ],
          };
        }),
      );
      showToast("Commentary line posted to the room (not mic STT).");
    },
    toggleRemind: async (upId) => {
      const item = upcoming.find((u) => u.id === upId);
      if (!item || remindBusyId) return;

      const email = remindEmailRef.current.trim();
      if (!item.reminded && !email) {
        setPendingRemindSessionId(upId);
        return;
      }
      if (!email) {
        showToast("Add an email to manage reminders.");
        setPendingRemindSessionId(upId);
        return;
      }

      setRemindBusyId(upId);
      try {
        if (item.reminded) {
          await clearReminderApi(upId, email);
          markRemindedLocal(upId, false);
          setUpcoming((prev) =>
            prev.map((u) => (u.id === upId ? { ...u, reminded: false } : u)),
          );
          showToast("Reminder removed.");
        } else {
          const result = await setReminderApi({ sessionId: upId, email });
          markRemindedLocal(upId, true);
          setUpcoming((prev) =>
            prev.map((u) => (u.id === upId ? { ...u, reminded: true } : u)),
          );
          if (result.emailed) {
            showToast(`Reminder set — confirmation emailed for "${item.title}"`);
          } else if (result.mailMode === "unset") {
            showToast(
              `Reminder saved for "${item.title}" (email delivery not configured)`,
            );
          } else {
            showToast(`Reminder saved for "${item.title}"`);
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Reminder update failed";
        showToast(message);
      } finally {
        setRemindBusyId(null);
      }
    },
    cancelRemindEmailPrompt: () => setPendingRemindSessionId(null),
    confirmRemindEmail: async (email) => {
      const trimmed = email.trim();
      const sessionId = pendingRemindSessionId;
      if (!sessionId || !trimmed) return;
      writeRemindEmail(trimmed);
      remindEmailRef.current = trimmed;
      setRemindEmail(trimmed);
      setPendingRemindSessionId(null);

      const item = upcoming.find((u) => u.id === sessionId);
      setRemindBusyId(sessionId);
      try {
        const result = await setReminderApi({
          sessionId,
          email: trimmed,
        });
        markRemindedLocal(sessionId, true);
        setUpcoming((prev) =>
          prev.map((u) =>
            u.id === sessionId ? { ...u, reminded: true } : u,
          ),
        );
        // Re-fetch so server reminded flags match this email
        await refreshDiscovery();
        const title = item?.title ?? "session";
        if (result.emailed) {
          showToast(`Reminder set — confirmation emailed for "${title}"`);
        } else if (result.mailMode === "unset") {
          showToast(
            `Reminder saved for "${title}" (email delivery not configured)`,
          );
        } else {
          showToast(`Reminder saved for "${title}"`);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Reminder update failed";
        showToast(message);
        throw err;
      } finally {
        setRemindBusyId(null);
      }
    },
    openProposeModal: () => setShowProposeModal(true),
    closeProposeModal: () => setShowProposeModal(false),
    submitProposeSession: async (input) => {
      if (!input.title.trim() || !input.hostName.trim()) return;
      const session = await proposeSessionApi(input);
      // Public feed excludes pending_review; hosts keep it for the approve queue.
      if (session.status !== "pending_review" || hostSession?.canHost) {
        setUpcoming((prev) => [session, ...prev]);
      }
      setShowProposeModal(false);
      showToast(
        session.status === "pending_review"
          ? `Session "${session.title}" submitted for host review — not on the public calendar until approved.`
          : `Session "${session.title}" added to the 24/7 Upcoming Schedule!`,
      );
    },
    submitCoreHostSession: async (input) => {
      if (!input.title.trim() || !input.hostName.trim() || !input.startsAt) {
        return;
      }
      if (!hostSession?.canHost) {
        throw new Error(
          "Sign in with a host magic-link before creating a core-host session",
        );
      }
      const session = await createCoreHostSessionApi({
        ...input,
        hostEmail: input.hostEmail || hostSession.email,
        hostId: input.hostId || hostSession.host?.id,
        hostName: input.hostName || hostSession.host?.displayName || hostSession.email,
      });
      if (session.status === "live") {
        setRooms((prev) => {
          const next = [
            upcomingSessionToLiveRoom(session, 0),
            ...prev.filter((r) => r.id !== session.id),
          ];
          roomsRef.current = next;
          return next;
        });
        setActiveRoomId(session.id);
      } else {
        setUpcoming((prev) => [
          session,
          ...prev.filter((u) => u.id !== session.id),
        ]);
      }
      // Re-sync from server when on Supabase so feed matches Postgres
      if (supabaseMode === "supabase" || discoveryFromSupabase) {
        await refreshDiscovery();
      }
      setShowProposeModal(false);
      showToast(
        session.status === "live"
          ? `Live room "${session.title}" is on the Active Broadcast feed.`
          : `Session "${session.title}" published to the Upcoming Schedule.`,
      );
    },
    approvePendingSession: async (sessionId, asLive = false) => {
      if (!hostSession?.canHost) {
        throw new Error(
          "Sign in with a host magic-link before approving sessions",
        );
      }
      const session = await approveSessionApi({
        sessionId,
        asLive,
        approvedByHostId: hostSession.host?.id,
      });
      if (session.status === "live") {
        setUpcoming((prev) => prev.filter((u) => u.id !== session.id));
        setRooms((prev) => {
          const next = [
            upcomingSessionToLiveRoom(session, 0),
            ...prev.filter((r) => r.id !== session.id),
          ];
          roomsRef.current = next;
          return next;
        });
      } else {
        setUpcoming((prev) =>
          prev.map((u) => (u.id === session.id ? session : u)),
        );
      }
      if (supabaseMode === "supabase" || discoveryFromSupabase) {
        await refreshDiscovery();
      }
      showToast(
        asLive
          ? `Approved "${session.title}" as live.`
          : `Approved "${session.title}" onto the Upcoming Schedule.`,
      );
    },
    requestHostMagicLink: async (email) => {
      const result = await requestHostMagicLinkApi(email);
      if (result.mock && result.sessionEstablished) {
        await refreshHostSession();
        showToast(
          `Mock host signed in as ${email} (Supabase Auth unset — no email sent).`,
        );
        return;
      }
      if (result.sent) {
        showToast(
          `Magic link sent to ${email}. Open it to finish host sign-in.`,
        );
        return;
      }
      throw new Error("Magic link was not sent");
    },
    refreshHostSession,
    signOutHost: async () => {
      await signOutHostApi();
      setHostSession(null);
      setHostDemoMode(false);
      showToast("Host signed out.");
    },
    refreshDiscovery,
    showToast,
    getActiveRoom,
    getUserRole,
    getTotalListeners,
  };

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error("useStudio must be used within StudioProvider");
  return ctx;
}
