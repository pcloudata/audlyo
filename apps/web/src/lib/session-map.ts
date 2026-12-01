import type { LiveRoom, UpcomingSession } from "@audlyo/shared";
import { getInitials } from "./utils";

const HOST_COLORS = [
  "from-amber-500 to-orange-600",
  "from-sky-500 to-indigo-600",
  "from-emerald-500 to-teal-600",
  "from-fuchsia-500 to-purple-600",
] as const;

/** Build a stage LiveRoom shell from a persisted live session row. */
export function upcomingSessionToLiveRoom(
  session: UpcomingSession,
  index = 0,
): LiveRoom {
  const color = HOST_COLORS[index % HOST_COLORS.length];
  const initials = getInitials(session.hostName || "Host");
  const startedAgo = Math.max(
    0,
    Math.floor(
      (Date.now() -
        Date.UTC(
          new Date().getUTCFullYear(),
          new Date().getUTCMonth(),
          new Date().getUTCDate() + session.dayOffset,
          session.utcHour,
          session.utcMinute,
        )) /
        60_000,
    ),
  );

  return {
    id: session.id,
    slug: session.id,
    category: session.category,
    title: session.title,
    subtitle: session.abstract || "Live discussion room",
    elapsedMin: Math.min(startedAgo, session.durationMin),
    totalMin: session.durationMin,
    listenersCount: 0,
    regionBadge: "Global • GDPR/DSA Compliant",
    featured: index === 0,
    status: "live",
    host: {
      id: `host-${session.id}`,
      name: session.hostName,
      role: session.hostRole,
      initials,
      color,
      isSpeaking: false,
      isMuted: false,
      verified: true,
    },
    speakers: [],
    transcript: [],
    scriptQueue: [],
    scriptCursor: 0,
    pendingRequests: [],
  };
}
