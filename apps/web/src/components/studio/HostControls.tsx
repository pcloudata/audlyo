"use client";

import type { LiveRoom } from "@audlyo/shared";
import { useStudio } from "@/lib/studio-store";
import { ShieldCheckIcon } from "./Icons";

export function HostModerationPanel({ room }: { room: LiveRoom }) {
  const {
    hostDemoMode,
    approveRequest,
    declineRequest,
    toggleSpeakerMuteByHost,
  } = useStudio();

  if (!hostDemoMode) return null;

  return (
    <div className="mb-5 rounded-2xl border border-emerald-500/40 bg-emerald-950/35 p-4 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-3">
        <div className="flex items-center gap-2">
          <span className="rounded bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
            Host Console Active
          </span>
          <span className="text-xs font-semibold">
            Host moderation (raise-hand queue & stage mute)
          </span>
        </div>
        <span className="font-mono text-[11px] opacity-75">
          Room ID: {room.id}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 font-mono text-[11px] uppercase tracking-wider opacity-75">
            Speaker Queue / Raised Hands ({room.pendingRequests.length})
          </div>
          {room.pendingRequests.length === 0 ? (
            <div className="py-2 text-xs italic opacity-65">
              No pending speaker requests. Try clicking &quot;Request to
              Speak&quot; as a listener to test promotion!
            </div>
          ) : (
            <div className="space-y-2">
              {room.pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-slate-800 bg-[#0B0D11]/90 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {req.name}{" "}
                      {req.isCurrentUser ? (
                        <span className="font-mono text-orange-500">(You)</span>
                      ) : null}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => approveRequest(room.id, req.id)}
                        className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                      >
                        Approve Mic
                      </button>
                      <button
                        type="button"
                        onClick={() => declineRequest(room.id, req.id)}
                        className="cursor-pointer rounded-lg border border-slate-700 px-2 py-1 text-[11px] opacity-75 hover:opacity-100"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 leading-snug opacity-75">
                    &quot;{req.pitch}&quot;
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="mb-2 font-mono text-[11px] uppercase tracking-wider opacity-75">
            Stage Audio Controls
          </div>
          <div className="space-y-1.5">
            {[room.host, ...room.speakers].map((sp) => (
              <div
                key={sp.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0D11]/90 px-3 py-1.5 text-xs"
              >
                <span className="truncate font-medium">{sp.name}</span>
                <button
                  type="button"
                  onClick={() => toggleSpeakerMuteByHost(room.id, sp.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                    sp.isMuted
                      ? "border border-red-500/30 bg-red-500/20 text-red-400"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {sp.isMuted ? "Unmute Mic" : "Force Mute"}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HostDemoPill() {
  const { hostDemoMode, toggleHostDemo, getActiveRoom, hostSession } =
    useStudio();
  const pendingCount = getActiveRoom()?.pendingRequests.length ?? 0;

  // Listeners stay account-light — only signed-in hosts see the control pill.
  if (!hostSession?.canHost) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
      <button
        type="button"
        onClick={toggleHostDemo}
        className={`flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-xl transition ${
          hostDemoMode
            ? "border-emerald-400 bg-emerald-600 text-white"
            : "border-slate-700 bg-[#1A202C] text-slate-100 hover:border-orange-500/60"
        }`}
      >
        <ShieldCheckIcon
          className={`h-3.5 w-3.5 ${hostDemoMode ? "text-white" : "text-orange-400"}`}
        />
        <span>Host Controls {hostDemoMode ? "ON" : "OFF"}</span>
        {pendingCount > 0 ? (
          <span className="rounded-full bg-orange-500 px-1.5 font-mono text-[10px] text-white">
            {pendingCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}
