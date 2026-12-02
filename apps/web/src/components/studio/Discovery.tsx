"use client";

import { CATEGORIES } from "@/lib/data";
import { useStudio } from "@/lib/studio-store";
import { formatScheduleTime } from "@/lib/utils";
import { Equalizer } from "./Equalizer";
import {
  BellIcon,
  BellRingIcon,
  ClockIcon,
  HeadphonesIcon,
  MicOffIcon,
  ShieldIcon,
} from "./Icons";

export function Discovery() {
  const {
    rooms,
    upcoming,
    categoryFilter,
    dayFilter,
    setCategoryFilter,
    setDayFilter,
    timezoneMode,
    userName,
    activeRoomId,
    initiateJoinRoom,
    toggleRemind,
    openSpeakDrawer,
    openProposeModal,
    discoveryFromSupabase,
    remindBusyId,
    remindEmail,
    hostSession,
    approvePendingSession,
    showToast,
  } = useStudio();

  // Public calendar is core-team upcoming only; hosts also see pending_review to approve.
  const visibleUpcoming = upcoming.filter(
    (item) =>
      item.status !== "pending_review" || Boolean(hostSession?.canHost),
  );
  const filteredUpcoming = visibleUpcoming.filter((item) => {
    const catOk =
      categoryFilter === "All" || item.category === categoryFilter;
    const dayOk = dayFilter === "All" || item.dayLabel === dayFilter;
    return catOk && dayOk;
  });
  const filtersActive = categoryFilter !== "All" || dayFilter !== "All";

  return (
    <>
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-500/30 bg-orange-500/15 px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-orange-400">
              <span className="h-2 w-2 animate-ping rounded-full bg-orange-500" />
              Live Now
            </span>
            <h2 className="text-lg font-bold text-white">
              Active Broadcast Rooms
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {discoveryFromSupabase
              ? "No account required to listen • Step-up verification to speak"
              : "Demo seed rooms (SB:mock) — listener totals are not live"}
          </span>
        </div>

        {rooms.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#232936] bg-[#141820]/60 px-6 py-12 text-center">
            <h3 className="text-base font-bold text-white">
              No live rooms yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
              {discoveryFromSupabase
                ? "Supabase is connected and the sessions calendar is empty. Create a core-host session as live, or propose one for review."
                : "No active broadcasts right now. Propose a session or create one as a core host."}
            </p>
            <button
              type="button"
              onClick={openProposeModal}
              className="mt-5 cursor-pointer rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
            >
              Propose / Create Session
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {rooms.map((room) => {
            const isCurrent = Boolean(userName) && activeRoomId === room.id;
            return (
              <div
                key={room.id}
                className={`flex flex-col justify-between rounded-2xl border bg-[#141820] p-5 shadow-lg transition ${
                  isCurrent
                    ? "border-orange-500/60"
                    : "border-[#232936] hover:border-slate-700"
                }`}
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-slate-700/80 bg-slate-800/90 px-2.5 py-0.5 text-[11px] font-medium text-orange-300">
                        {room.category}
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[11px] text-slate-400">
                        <ClockIcon className="h-3 w-3 text-orange-400" />
                        {room.elapsedMin}m / {room.totalMin}m
                      </span>
                    </div>
                    <span
                      className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400"
                      title={
                        discoveryFromSupabase
                          ? undefined
                          : "Demo filler count for local SB:mock — not a live production total"
                      }
                    >
                      <Equalizer
                        colorClass="bg-orange-400"
                        active={room.listenersCount > 0}
                      />
                      <span
                        className={`font-semibold ${
                          discoveryFromSupabase
                            ? "text-slate-200"
                            : "text-amber-300"
                        }`}
                      >
                        {room.listenersCount}
                      </span>{" "}
                      {discoveryFromSupabase
                        ? room.listenersCount === 1
                          ? "listener"
                          : "listeners"
                        : "demo listeners"}
                    </span>
                  </div>

                  <h3 className="mb-1.5 text-base font-bold leading-snug text-white sm:text-lg">
                    {room.title}
                  </h3>
                  <p className="mb-4 text-xs leading-relaxed text-slate-400">
                    {room.subtitle}
                  </p>

                  <div className="mb-5 space-y-2">
                    {[room.host, ...room.speakers].map((sp, idx) => (
                      <div
                        key={sp.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#232936]/80 bg-[#0B0D11]/70 px-2.5 py-1 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[10px] font-bold text-white ${sp.color} ${
                              sp.isSpeaking ? "speaking-ring-amber" : ""
                            }`}
                          >
                            {sp.initials}
                          </div>
                          <div className="truncate">
                            <span className="font-semibold text-slate-100">
                              {sp.name}
                            </span>
                            <span className="ml-1.5 hidden text-slate-500 sm:inline">
                              {sp.role}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {idx === 0 ? (
                            <span className="rounded bg-orange-500/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-orange-400">
                              Host
                            </span>
                          ) : (
                            <span className="font-mono text-[10px] text-slate-500">
                              Speaker
                            </span>
                          )}
                          {sp.isMuted ? (
                            <MicOffIcon className="h-3.5 w-3.5 text-slate-500" />
                          ) : (
                            <Equalizer
                              colorClass="bg-orange-400"
                              active={sp.isSpeaking}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#232936] pt-3">
                  <span className="flex items-center gap-1 text-[11px] text-slate-500">
                    <ShieldIcon className="h-3.5 w-3.5 text-emerald-500" />
                    {room.regionBadge}
                  </span>
                  <button
                    type="button"
                    onClick={() => initiateJoinRoom(room.id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                      isCurrent
                        ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                        : "bg-white text-zinc-950 hover:bg-orange-500 hover:text-white"
                    }`}
                  >
                    <HeadphonesIcon className="h-3.5 w-3.5" />
                    <span>
                      {isCurrent ? "Return to Room" : "Join as Listener"}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              24/7 Global Upcoming Schedule
            </h2>
            <p className="text-xs text-slate-400">
              Core-team published sessions
              {hostSession?.canHost
                ? " · pending community proposals visible to hosts"
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-[#232936] bg-[#141820] p-1 text-xs">
              {["All", "Today", "Tomorrow"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDayFilter(d)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition ${
                    dayFilter === d
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategoryFilter(c)}
                  className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs transition ${
                    categoryFilter === c
                      ? "border-orange-500/40 bg-orange-500/15 font-medium text-orange-300"
                      : "border-[#232936] bg-[#141820] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredUpcoming.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#232936] bg-[#141820]/60 px-6 py-10 text-center">
            <h3 className="text-sm font-bold text-white">
              {filtersActive && visibleUpcoming.length > 0
                ? "No sessions match these filters"
                : "No upcoming sessions"}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs text-slate-400">
              {filtersActive && visibleUpcoming.length > 0
                ? `Nothing in ${dayFilter === "All" ? "all days" : dayFilter}${
                    categoryFilter !== "All" ? ` · ${categoryFilter}` : ""
                  }. Clear filters to see the full schedule.`
                : discoveryFromSupabase
                  ? "The public calendar is empty. A signed-in core host can publish a session, or propose one for review."
                  : "Nothing on the public schedule yet."}
            </p>
            {filtersActive && visibleUpcoming.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("All");
                  setDayFilter("All");
                }}
                className="mt-4 cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 hover:border-orange-500 hover:text-white"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openProposeModal}
                className="mt-4 cursor-pointer rounded-xl border border-orange-500/40 bg-orange-500/15 px-4 py-2 text-xs font-semibold text-orange-300 hover:bg-orange-500/25"
              >
                Propose / Create Session
              </button>
            )}
          </div>
        ) : (
        <div className="divide-y divide-[#232936] rounded-2xl border border-[#232936] bg-[#141820]">
          {filteredUpcoming.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 p-4 transition hover:bg-[#181D27] sm:p-5 lg:flex-row lg:items-center"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="shrink-0 sm:w-36">
                  <div className="font-mono text-xs font-semibold text-orange-400">
                    {formatScheduleTime(item, timezoneMode)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {item.dayLabel} • {item.durationMin}m
                    {item.status === "pending_review" ? (
                      <span className="ml-1 text-amber-400">· pending</span>
                    ) : null}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                      {item.category}
                    </span>
                    <span className="text-xs text-slate-400">
                      Host:{" "}
                      <strong className="text-slate-200">{item.hostName}</strong>{" "}
                      ({item.hostRole})
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-white sm:text-base">
                    {item.title}
                  </h4>
                  <p className="mt-1 max-w-3xl text-xs text-slate-400">
                    {item.abstract}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1 self-end lg:self-center">
                <div className="flex items-center gap-2">
                  {item.status === "pending_review" && hostSession?.canHost ? (
                    <button
                      type="button"
                      onClick={() => {
                        void approvePendingSession(item.id, false).catch(
                          (err: unknown) =>
                            showToast(
                              err instanceof Error
                                ? err.message
                                : "Approve failed",
                            ),
                        );
                      }}
                      className="cursor-pointer rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      Approve
                    </button>
                  ) : null}
                  {item.status === "pending_review" ? (
                    <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300">
                      Host review queue
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={remindBusyId === item.id}
                        onClick={() => void toggleRemind(item.id)}
                        aria-pressed={item.reminded}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition disabled:cursor-wait disabled:opacity-60 ${
                          item.reminded
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-[#232936] bg-[#0B0D11] text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        {item.reminded ? (
                          <BellRingIcon className="h-3.5 w-3.5" />
                        ) : (
                          <BellIcon className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {remindBusyId === item.id
                            ? "Saving…"
                            : item.reminded
                              ? "Reminded"
                              : "Remind Me"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openSpeakDrawer(item.title)}
                        className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 transition hover:border-orange-500 hover:bg-orange-500 hover:text-white"
                      >
                        Request Speaker Spot
                      </button>
                    </>
                  )}
                </div>
                {item.status !== "pending_review" &&
                item.reminded &&
                remindEmail ? (
                  <p className="max-w-[14rem] text-right text-[10px] text-slate-500">
                    Reminder for {remindEmail}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        )}
      </section>
    </>
  );
}
