"use client";

import { useStudio } from "@/lib/studio-store";
import { Equalizer } from "./Equalizer";
import { VolumeIcon, VolumeXIcon } from "./Icons";

export function MiniPlayer() {
  const {
    subView,
    userName,
    getActiveRoom,
    liveCaptionByRoom,
    audioMuted,
    toggleAudioMute,
    initiateJoinRoom,
    captionsMode,
    liveCaptionsActive,
  } = useStudio();

  if (subView !== "discovery" || !userName) return null;

  const room = getActiveRoom();
  if (!room) return null;
  const streaming = liveCaptionByRoom[room.id];
  const last = room.transcript[room.transcript.length - 1];
  const speakerName =
    streaming?.speakerName || last?.speakerName || room.host.name;
  const idleHint =
    captionsMode === "enabled" || liveCaptionsActive
      ? "Listening — live captions appear when speakers talk"
      : room.scriptQueue.length
        ? "Demo caption stream…"
        : "Listening — captions appear when commentary is posted";
  const text =
    streaming?.visibleText || last?.text || idleHint;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-orange-500/40 bg-[#141820]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 pr-44">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orange-500/40 bg-orange-500/20">
            <Equalizer colorClass="bg-orange-400" active={!audioMuted} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase text-orange-400">
              <span>Listening Live • {room.title}</span>
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-200">
              <span className="font-semibold text-orange-300">
                [CC] {speakerName}:
              </span>{" "}
              <span className="opacity-90">{text}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleAudioMute}
            className="cursor-pointer rounded-xl border border-[#232936] bg-[#0B0D11] p-2 text-slate-200 hover:text-white"
            title="Mute/Unmute"
          >
            {audioMuted ? (
              <VolumeXIcon className="h-4 w-4" />
            ) : (
              <VolumeIcon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => initiateJoinRoom(room.id)}
            className="cursor-pointer rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-600"
          >
            Open Stage
          </button>
        </div>
      </div>
    </div>
  );
}
