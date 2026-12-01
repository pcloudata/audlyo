export type UserRole = "listener" | "pending" | "speaker";

export type TimezoneMode = "LOCAL" | "UTC";

export type SessionStatus = "live" | "upcoming" | "pending_review" | "ended";

export interface Participant {
  id: string;
  name: string;
  role: string;
  initials: string;
  /** Tailwind gradient fragment, e.g. "from-amber-500 to-orange-600" */
  color: string;
  isSpeaking: boolean;
  isMuted: boolean;
  verified: boolean;
}

export interface TranscriptEntry {
  id: string;
  speakerId: string;
  speakerName: string;
  role: string;
  initials: string;
  color: string;
  /** HH:MM:SS in UTC */
  utcTime: string;
  text: string;
}

export interface ScriptLine {
  speakerId: string;
  text: string;
}

export interface SpeakerRequest {
  id: string;
  name: string;
  email: string;
  profileUrl: string;
  pitch: string;
  isCurrentUser?: boolean;
}

export interface LiveRoom {
  id: string;
  slug: string;
  category: string;
  title: string;
  subtitle: string;
  elapsedMin: number;
  totalMin: number;
  listenersCount: number;
  regionBadge: string;
  featured: boolean;
  host: Participant;
  speakers: Participant[];
  transcript: TranscriptEntry[];
  scriptQueue: ScriptLine[];
  scriptCursor: number;
  pendingRequests: SpeakerRequest[];
  status: SessionStatus;
}

export interface UpcomingSession {
  id: string;
  utcHour: number;
  utcMinute: number;
  dayOffset: number;
  dayLabel: string;
  durationMin: number;
  category: string;
  title: string;
  abstract: string;
  hostName: string;
  hostRole: string;
  speakersCount: number;
  reminded: boolean;
  status: SessionStatus;
  /** Email for remind-me when Supabase is wired */
  remindEmail?: string;
}

export interface AudienceMember {
  name: string;
  loc: string;
  initials: string;
}

export interface LiveCaption {
  speakerId: string;
  speakerName: string;
  role: string;
  initials: string;
  color: string;
  words: string[];
  wordIndex: number;
  visibleText: string;
}

export interface ProposeSessionInput {
  title: string;
  category: string;
  durationMin: number;
  utcHour: number;
  hostName: string;
  hostEmail: string;
  abstract: string;
}

export interface ReminderInput {
  sessionId: string;
  email: string;
}

export interface JoinTokenRequest {
  roomId: string;
  displayName: string;
  role: UserRole;
  /** Stable LiveKit participant identity when reconnecting / promoting */
  identity?: string;
}
