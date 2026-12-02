"use client";

import { useStudio } from "@/lib/studio-store";
import { HostSignIn } from "./HostSignIn";
import { GlobeIcon, PlusIcon, RadioIcon } from "./Icons";

export function StudioHeader() {
  const {
    rooms,
    getTotalListeners,
    timezoneMode,
    toggleTimezone,
    openProposeModal,
    backToSchedule,
    livekitMode,
    supabaseMode,
    discoveryFromSupabase,
  } = useStudio();

  return (
    <header className="border-b border-[#232936] bg-[#0B0D11]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={backToSchedule}
            className="group flex cursor-pointer items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 font-bold text-white shadow-lg shadow-orange-500/20">
              <RadioIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-white">
                  audlyo
                </span>
                <span className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-400">
                  24/7 Global
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Live Intellectual Audio Rooms
              </p>
            </div>
          </button>

          <div className="hidden items-center gap-2 rounded-full border border-[#232936] bg-[#141820] px-3 py-1.5 font-mono text-xs lg:flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-orange-500" />
            <span className="font-semibold text-orange-400">
              {rooms.length} Rooms Live
            </span>
            <span className="text-slate-600">•</span>
            <span
              className={
                discoveryFromSupabase ? "text-slate-300" : "text-amber-300"
              }
              title={
                discoveryFromSupabase
                  ? "Sum of live room listener counts"
                  : "Demo filler totals for local SB:mock — not production listeners"
              }
            >
              {discoveryFromSupabase
                ? `${getTotalListeners().toLocaleString()} Listening`
                : `${getTotalListeners().toLocaleString()} demo listeners`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="hidden items-center gap-1.5 rounded-xl border border-[#232936] bg-[#141820] px-2.5 py-1.5 font-mono text-[10px] text-slate-500 sm:flex"
            title={
              livekitMode === "misconfig"
                ? "LiveKit env incomplete, URL/key mismatch, or API secret does not match key — re-copy key+secret from the same Cloud project (no quotes) and redeploy"
                : "Integration mode (mock until keys are set)"
            }
          >
            <span
              className={
                livekitMode === "misconfig" ? "text-amber-400" : undefined
              }
            >
              LK:{livekitMode}
            </span>
            <span className="text-slate-700">·</span>
            <span>SB:{supabaseMode}</span>
          </div>

          <HostSignIn />

          <button
            type="button"
            onClick={toggleTimezone}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#232936] bg-[#141820] px-3 py-2 font-mono text-xs text-slate-300 hover:bg-[#1B202B]"
            title="Switch between Local CST and UTC"
          >
            <GlobeIcon className="h-3.5 w-3.5 text-orange-400" />
            <span>
              {timezoneMode === "LOCAL"
                ? "America/Chicago (CST)"
                : "UTC / GMT+0"}
            </span>
          </button>

          <button
            type="button"
            onClick={openProposeModal}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-600"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Propose / Create Session</span>
          </button>
        </div>
      </div>
    </header>
  );
}
