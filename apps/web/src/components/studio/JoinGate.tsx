"use client";

import { useEffect, useRef, useState } from "react";
import { useStudio } from "@/lib/studio-store";
import { XIcon } from "./Icons";

export function JoinGate() {
  const {
    pendingJoinRoomId,
    rooms,
    getActiveRoom,
    closeJoinModal,
    submitListenerJoin,
    livekitMode,
    livekitState,
    livekitParticipantCount,
  } = useStudio();
  const [name, setName] = useState("");
  const [consented, setConsented] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingJoinRoomId) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setName("");
      setConsented(false);
    }
  }, [pendingJoinRoomId]);

  if (!pendingJoinRoomId) return null;

  const targetRoom =
    rooms.find((r) => r.id === pendingJoinRoomId) || getActiveRoom();

  if (!targetRoom) return null;

  const livekitConnected =
    livekitMode === "livekit" && livekitState === "connected";
  const listeningLabel = livekitConnected
    ? `${livekitParticipantCount} in LiveKit room`
    : "Listener count from LiveKit when connected";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#141820] p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded bg-orange-500/15 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-orange-400">
              Account-Light Entry
            </span>
            <h3 className="mt-2 text-lg font-bold leading-snug">
              Join Live Discussion
            </h3>
          </div>
          <button
            type="button"
            onClick={closeJoinModal}
            className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
            aria-label="Close"
          >
            <XIcon />
          </button>
        </div>

        <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs text-slate-300">
          <div className="mb-0.5 font-semibold">{targetRoom.title}</div>
          <div className="opacity-75">
            Hosted by {targetRoom.host.name} • {listeningLabel}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitListenerJoin(name, consented);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              Display Name{" "}
              <span className="opacity-60">(shown in participant list)</span>
            </label>
            <input
              ref={inputRef}
              type="text"
              required
              maxLength={32}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Alex Chen or Alex (SF)"
              className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-orange-500"
            />
          </div>

          <label className="flex cursor-pointer select-none items-start gap-2.5 text-xs leading-relaxed opacity-85">
            <input
              type="checkbox"
              required
              checked={consented}
              onChange={(e) => setConsented(e.target.checked)}
              className="mt-0.5 rounded accent-orange-600"
            />
            <span>
              No account or password required. I confirm I meet regional age
              requirements and agree to Audlyo&apos;s{" "}
              <strong>Community Standards & Regional Policy</strong>.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeJoinModal}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!consented || !name.trim()}
              className="cursor-pointer rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Enter Room as Listener →
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
