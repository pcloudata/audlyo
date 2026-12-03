"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveRoom } from "@audlyo/shared";
import { useStudio } from "@/lib/studio-store";
import { formatTranscriptEntryTime } from "@/lib/utils";
import { Equalizer } from "./Equalizer";
import { CaptionsIcon, CopyIcon, SearchIcon } from "./Icons";

export function TranscriptPanel({ room }: { room: LiveRoom }) {
  const {
    liveCaptionByRoom,
    transcriptSearch,
    setTranscriptSearch,
    transcriptShowTimestamps,
    transcriptAutoScroll,
    toggleTranscriptAutoScroll,
    toggleTranscriptTimestamps,
    copyTranscript,
    timezoneMode,
    audioMuted,
    getUserRole,
    submitUserSpokenLine,
    captionsMode,
    liveCaptionsActive,
    livekitMode,
    livekitState,
  } = useStudio();

  const streaming = liveCaptionByRoom[room.id];
  const role = getUserRole(room.id);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [speakLine, setSpeakLine] = useState("");
  const hasDemoScript = room.scriptQueue.length > 0 && captionsMode !== "enabled";
  const livekitConnected =
    livekitMode === "livekit" && livekitState === "connected";
  const captionsModeUi = (() => {
    if (captionsMode === "misconfig") return "misconfig";
    if (captionsMode === "enabled" && (liveCaptionsActive || livekitConnected)) {
      return "live";
    }
    if (captionsMode === "enabled") return "waiting";
    if (hasDemoScript) return "demo";
    if (room.transcript.length > 0 || streaming) return "commentary";
    return "idle";
  })();

  const query = transcriptSearch.trim().toLowerCase();
  const entries = room.transcript.filter((entry) => {
    if (!query) return true;
    return (
      entry.text.toLowerCase().includes(query) ||
      entry.speakerName.toLowerCase().includes(query)
    );
  });

  useEffect(() => {
    if (transcriptAutoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [room.transcript, streaming?.visibleText, transcriptAutoScroll]);

  const badgeClass =
    captionsModeUi === "demo" || captionsModeUi === "misconfig"
      ? "bg-amber-500/15 text-amber-300"
      : captionsModeUi === "live"
        ? "bg-emerald-500/15 text-emerald-400"
        : captionsModeUi === "waiting" || captionsModeUi === "commentary"
          ? "bg-sky-500/15 text-sky-300"
          : "bg-slate-800 text-slate-500";

  const badgeLabel =
    captionsModeUi === "demo"
      ? "Demo captions (not real STT)"
      : captionsModeUi === "misconfig"
        ? "Captions misconfig"
        : captionsModeUi === "live"
          ? "Live captions"
          : captionsModeUi === "waiting"
            ? "Live captions (waiting for agent)"
            : captionsModeUi === "commentary"
              ? "Room commentary"
              : "Captions idle";

  const emptyMessage = query
    ? `No commentary lines matching "${transcriptSearch}".`
    : captionsModeUi === "demo"
      ? "Waiting for demo caption stream…"
      : captionsModeUi === "misconfig"
        ? "Captions enabled but LiveKit is incomplete — fix LIVEKIT_* then redeploy."
        : captionsModeUi === "live" || captionsModeUi === "waiting"
          ? "No live captions yet. Speaker audio is transcribed via LiveKit Inference (Deepgram Nova-3) — ephemeral only, not archived."
          : "No live captions yet. Ephemeral commentary appears when speakers contribute — set LIVEKIT_CAPTIONS_ENABLED for real STT.";

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-[#232936] bg-[#0B0D11] text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-orange-400">
            <CaptionsIcon className="h-4 w-4" />
            <span>Live Speaker Commentary</span>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTranscriptTimestamps}
            className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] transition ${
              transcriptShowTimestamps
                ? "border-slate-700 bg-slate-800 text-white"
                : "border-slate-800 text-slate-500"
            }`}
            title="Toggle timestamps"
          >
            Time
          </button>
          <button
            type="button"
            onClick={toggleTranscriptAutoScroll}
            className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] transition ${
              transcriptAutoScroll
                ? "border-orange-500/40 bg-orange-500/15 text-orange-400"
                : "border-slate-800 text-slate-500"
            }`}
            title="Toggle auto-scroll"
          >
            Auto-Scroll: {transcriptAutoScroll ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() => void copyTranscript(room.id)}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[10px] text-slate-300 transition hover:text-white"
            title="Copy full transcript"
          >
            <CopyIcon />
            <span>Copy</span>
          </button>
        </div>
      </div>

      <div className="border-b border-slate-800 px-4 py-2">
        <div className="relative">
          <SearchIcon className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={transcriptSearch}
            onChange={(e) => setTranscriptSearch(e.target.value)}
            placeholder="Filter commentary by keyword or speaker..."
            className="w-full rounded-lg border border-slate-800 bg-[#141820] py-1.5 pr-3 pl-8 text-xs text-slate-100 outline-none placeholder:text-slate-500"
          />
        </div>
      </div>

      <div
        ref={scrollRef}
        className="max-h-80 space-y-3.5 overflow-y-auto p-4 scroll-smooth sm:max-h-96"
      >
        {entries.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            {emptyMessage}
          </div>
        ) : (
          entries.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 text-xs leading-relaxed"
            >
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[10px] font-bold text-white ${item.color}`}
              >
                {item.initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-white">{item.speakerName}</span>
                  <span
                    className={`rounded px-1.5 font-mono text-[9px] uppercase ${
                      item.role === "Host"
                        ? "bg-orange-500/15 text-orange-400"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {item.role}
                  </span>
                  {transcriptShowTimestamps ? (
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatTranscriptEntryTime(item.utcTime, timezoneMode)}
                    </span>
                  ) : null}
                </div>
                <p className="text-slate-300">{item.text}</p>
              </div>
            </div>
          ))
        )}

        {streaming && !query ? (
          <div className="flex items-start gap-3 rounded-xl border border-orange-500/30 bg-orange-500/10 p-2.5 text-xs leading-relaxed">
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[10px] font-bold text-white ${streaming.color}`}
            >
              {streaming.initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex items-center gap-2">
                <span className="font-bold text-white">
                  {streaming.speakerName}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-orange-400">
                  <Equalizer
                    colorClass="bg-orange-400"
                    active={!audioMuted}
                  />
                  <span>Speaking now...</span>
                </span>
              </div>
              <p className="font-medium text-slate-100">
                {streaming.visibleText}
                <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle bg-orange-400" />
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {role === "speaker" && captionsMode !== "enabled" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitUserSpokenLine(room.id, speakLine);
            setSpeakLine("");
          }}
          className="flex items-center gap-2 border-t border-slate-800 bg-emerald-950/20 p-3"
        >
          <input
            type="text"
            value={speakLine}
            onChange={(e) => setSpeakLine(e.target.value)}
            placeholder="Type a line to post as ephemeral commentary (demo — not mic STT)…"
            className="flex-1 rounded-lg border border-emerald-500/40 bg-[#0B0D11] px-3 py-1.5 text-xs text-white outline-none"
          />
          <button
            type="submit"
            className="shrink-0 cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            Post line
          </button>
        </form>
      ) : null}
    </div>
  );
}
