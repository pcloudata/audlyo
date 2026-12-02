"use client";

import { useStudio } from "@/lib/studio-store";
import { Equalizer } from "./Equalizer";
import { HostModerationPanel } from "./HostControls";
import {
  ArrowLeftIcon,
  BadgeCheckIcon,
  HandIcon,
  MicIcon,
  MicOffIcon,
  ShareIcon,
  ShieldCheckIcon,
  VolumeIcon,
  VolumeXIcon,
} from "./Icons";
import { TranscriptPanel } from "./TranscriptPanel";

export function LiveRoom() {
  const {
    getActiveRoom,
    getUserRole,
    backToSchedule,
    audioMuted,
    toggleAudioMute,
    userName,
    userInitials,
    userMicMuted,
    toggleUserMic,
    openSpeakDrawer,
    demoteSelfToListener,
    livekitMode,
    livekitState,
    livekitIdentity,
    livekitCanPublish,
    livekitParticipants,
    livekitParticipantCount,
    shareRoom,
  } = useStudio();

  const room = getActiveRoom();
  if (!room) {
    return (
      <div className="rounded-2xl border border-dashed border-[#232936] bg-[#141820]/60 px-6 py-16 text-center">
        <h2 className="text-lg font-bold text-white">No live room selected</h2>
        <p className="mt-2 text-xs text-slate-400">
          Return to the schedule and join an active broadcast.
        </p>
        <button
          type="button"
          onClick={backToSchedule}
          className="mt-5 cursor-pointer rounded-xl bg-orange-500 px-5 py-2 text-xs font-semibold text-white"
        >
          Back to Schedule
        </button>
      </div>
    );
  }
  const role = getUserRole(room.id);
  const stageCount =
    1 + room.speakers.length + (role === "speaker" ? 1 : 0);

  const livekitConnected =
    livekitMode === "livekit" && livekitState === "connected";
  const remoteAudience = livekitConnected
    ? livekitParticipants.filter((p) => !p.isLocal)
    : [];
  // Prefer LiveKit roster; never surface seed filler listener counts as "in room".
  const audienceCount = livekitConnected
    ? livekitParticipantCount
    : (userName ? 1 : 0) + remoteAudience.length;
  const micPublishReady =
    livekitMode !== "livekit" ||
    livekitState !== "connected" ||
    livekitCanPublish;

  const livekitBadge =
    livekitMode === "misconfig"
      ? "LiveKit • Misconfig"
      : livekitMode === "livekit"
        ? livekitState === "connected"
          ? "LiveKit • Connected"
          : livekitState === "connecting"
            ? "LiveKit • Connecting…"
            : livekitState === "error"
              ? "LiveKit • Error"
              : `LiveKit • ${livekitState}`
        : "Mock SFU • set LIVEKIT_* for real audio";

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={backToSchedule}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#232936] bg-[#141820] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to 24/7 Schedule (Keep Listening)</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-lg border border-[#232936] bg-[#141820] px-2.5 py-1 font-mono text-[11px] text-emerald-400">
            <ShieldCheckIcon className="h-3.5 w-3.5" />
            {room.regionBadge}
          </span>
          <button
            type="button"
            onClick={() => void shareRoom(room.id)}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#232936] bg-[#141820] px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            title="Copy or share a link to this room"
          >
            <ShareIcon className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
        </div>
      </div>

      <HostModerationPanel room={room} />

      <div className="rounded-3xl border border-[#232936] bg-[#141820] p-5 shadow-2xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232936] pb-5">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-orange-400">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-orange-500" />
                ON AIR • {room.totalMin - room.elapsedMin}m remaining
              </span>
              <span className="text-xs text-slate-400">{room.category}</span>
            </div>
            <h1 className="text-xl font-bold leading-snug text-white sm:text-2xl">
              {room.title}
            </h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              {room.subtitle}
            </p>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-slate-400">
              Live Stage ({stageCount} Speakers)
            </span>
            <span
              className={`flex items-center gap-1.5 font-mono text-xs ${
                livekitConnected ? "text-emerald-400" : "text-orange-400"
              }`}
              title={
                livekitIdentity
                  ? `identity=${livekitIdentity}; canPublish=${livekitCanPublish}`
                  : undefined
              }
            >
              <Equalizer colorClass="bg-orange-400" active={!audioMuted} />
              <span>{livekitBadge}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {[room.host, ...room.speakers].map((sp, idx) => (
                  <div
                    key={sp.id}
                    className={`relative flex flex-col items-center rounded-2xl border bg-[#0B0D11] p-4 text-center ${
                      sp.isSpeaking && !audioMuted
                        ? "border-orange-500/60"
                        : "border-[#232936]"
                    }`}
                  >
                    <span
                      className={`absolute top-3 left-3 rounded px-2 py-0.5 font-mono text-[10px] uppercase ${
                        idx === 0
                          ? "bg-orange-500/20 text-orange-400"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {idx === 0 ? "Host" : "Speaker"}
                    </span>

                    <div
                      className={`mt-3 mb-2.5 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br text-base font-bold text-white ${sp.color} ${
                        sp.isSpeaking && !audioMuted
                          ? "speaking-ring-amber"
                          : ""
                      }`}
                    >
                      {sp.initials}
                    </div>

                    <div className="flex items-center gap-1 text-sm font-bold text-white">
                      <span className="truncate">{sp.name}</span>
                      <BadgeCheckIcon className="h-4 w-4 shrink-0 text-sky-400" />
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                      {sp.role}
                    </div>

                    <div className="mt-3 flex w-full items-center justify-center gap-2 border-t border-[#232936] pt-2 font-mono text-[11px]">
                      {sp.isMuted ? (
                        <span className="flex items-center gap-1 text-slate-500">
                          <MicOffIcon className="h-3.5 w-3.5" /> Muted
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-orange-400">
                          <Equalizer
                            colorClass="bg-orange-400"
                            active={sp.isSpeaking && !audioMuted}
                          />
                          {sp.isSpeaking ? "Speaking" : "Mic Live"}
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {role === "speaker" ? (
                  <div className="relative flex flex-col items-center rounded-2xl border-2 border-emerald-500/70 bg-[#0B0D11] p-4 text-center">
                    <span className="absolute top-3 left-3 rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                      You • Stage
                    </span>
                    <div
                      className={`mt-3 mb-2.5 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-base font-bold text-white ${
                        !userMicMuted && micPublishReady
                          ? "speaking-ring-emerald"
                          : ""
                      }`}
                    >
                      {userInitials || "YO"}
                    </div>
                    <div className="text-sm font-bold text-white">
                      {userName || "You"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-400">
                      Guest Speaker
                    </div>
                    <div className="mt-3 flex w-full items-center justify-center gap-1.5 border-t border-[#232936] pt-2">
                      {micPublishReady ? (
                        <button
                          type="button"
                          onClick={toggleUserMic}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-semibold ${
                            userMicMuted
                              ? "bg-red-500/20 text-red-300"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {userMicMuted ? "Unmute" : "Mic Live"}
                        </button>
                      ) : (
                        <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                          Publish pending
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => demoteSelfToListener(room.id)}
                        className="cursor-pointer rounded-lg bg-slate-800 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                        title="Step down to audience"
                      >
                        Leave
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="mt-6 border-t border-[#232936] pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-slate-400">
                    Audience ({audienceCount} in room)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {livekitConnected
                      ? "LiveKit participants"
                      : "No demo roster — LiveKit shows real listeners"}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {role !== "speaker" && userName ? (
                    <div className="flex flex-col items-center rounded-xl border border-orange-500/40 bg-orange-500/10 p-2 text-center">
                      <div className="relative mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 text-xs font-bold text-white">
                        {userInitials || "YO"}
                        {role === "pending" ? (
                          <span className="absolute -top-1 -right-1 text-xs">
                            ✋
                          </span>
                        ) : null}
                      </div>
                      <div className="w-full truncate text-[10px] font-semibold text-white">
                        {userName}
                      </div>
                      <div className="font-mono text-[9px] text-orange-400">
                        {role === "pending" ? "Raised" : "You"}
                      </div>
                    </div>
                  ) : null}

                  {remoteAudience.map((person) => (
                    <div
                      key={person.identity}
                      className="flex flex-col items-center rounded-xl border border-[#232936] bg-[#0B0D11]/80 p-2 text-center"
                    >
                      <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-300">
                        {person.initials}
                      </div>
                      <div className="w-full truncate text-[10px] font-medium text-slate-200">
                        {person.name}
                      </div>
                      <div className="w-full truncate text-[9px] text-slate-500">
                        Listener
                      </div>
                    </div>
                  ))}
                </div>

                {!userName && remoteAudience.length === 0 ? (
                  <p className="mt-3 text-center text-[11px] text-slate-500">
                    {livekitConnected
                      ? "You are the only connected participant so far."
                      : "Join the room to appear here. LiveKit will list real listeners when connected."}
                  </p>
                ) : livekitConnected &&
                  remoteAudience.length === 0 &&
                  userName ? (
                  <p className="mt-3 text-center text-[11px] text-slate-500">
                    No other listeners connected yet.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="xl:col-span-5">
              <TranscriptPanel room={room} />
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#232936] pt-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleAudioMute}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                audioMuted
                  ? "border-red-500/40 bg-red-500/15 text-red-300"
                  : "border-[#232936] bg-[#0B0D11] text-slate-200 hover:border-slate-600"
              }`}
            >
              {audioMuted ? (
                <VolumeXIcon className="h-4 w-4" />
              ) : (
                <VolumeIcon className="h-4 w-4" />
              )}
              <span>
                {audioMuted ? "Room Audio Muted" : "Listening Live"}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {role === "listener" ? (
              <button
                type="button"
                onClick={() => openSpeakDrawer()}
                className="flex cursor-pointer items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-orange-500/20 hover:bg-orange-600"
              >
                <HandIcon className="h-4 w-4" />
                <span>Request to Speak (Raise Hand)</span>
              </button>
            ) : role === "pending" ? (
              <span className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-300">
                <span>✋ Hand Raised — Pending Host Approval</span>
              </span>
            ) : micPublishReady ? (
              <button
                type="button"
                onClick={toggleUserMic}
                className={`flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white ${
                  userMicMuted ? "bg-red-600" : "bg-emerald-600"
                }`}
              >
                {userMicMuted ? (
                  <MicOffIcon className="h-4 w-4" />
                ) : (
                  <MicIcon className="h-4 w-4" />
                )}
                <span>
                  {userMicMuted ? "Unmute Microphone" : "Microphone Live"}
                </span>
              </button>
            ) : (
              <span className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-300">
                <MicOffIcon className="h-4 w-4" />
                <span>Mic publish not granted yet</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
