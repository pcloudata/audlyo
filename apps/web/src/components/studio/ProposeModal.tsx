"use client";

import { useEffect, useMemo, useState } from "react";
import { useStudio } from "@/lib/studio-store";
import { XIcon } from "./Icons";

type CreateMode = "community" | "core_host";

function defaultStartsAtLocal(): string {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ProposeModal() {
  const {
    showProposeModal,
    closeProposeModal,
    submitProposeSession,
    submitCoreHostSession,
    userName,
    supabaseMode,
    showToast,
    hostSession,
  } = useStudio();
  const [mode, setMode] = useState<CreateMode>("community");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("AI Research");
  const [durationMin, setDurationMin] = useState(60);
  const [utcHour, setUtcHour] = useState(13);
  const [startsAtLocal, setStartsAtLocal] = useState(defaultStartsAtLocal);
  const [publishAs, setPublishAs] = useState<"upcoming" | "live">("upcoming");
  const [hostName, setHostName] = useState(userName || "");
  const [hostEmail, setHostEmail] = useState("");
  const [abstract, setAbstract] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const canCoreCreate = Boolean(hostSession?.canHost);

  useEffect(() => {
    if (showProposeModal && userName && !hostName) {
      setHostName(userName);
    }
  }, [showProposeModal, userName, hostName]);

  useEffect(() => {
    if (!showProposeModal || !hostSession) return;
    if (hostSession.host?.displayName && !hostName) {
      setHostName(hostSession.host.displayName);
    }
    if (hostSession.email && !hostEmail) {
      setHostEmail(hostSession.email);
    }
  }, [showProposeModal, hostSession, hostName, hostEmail]);

  useEffect(() => {
    if (!canCoreCreate && mode === "core_host") {
      setMode("community");
    }
  }, [canCoreCreate, mode]);

  const startsAtIso = useMemo(() => {
    if (!startsAtLocal) return "";
    const parsed = new Date(startsAtLocal);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toISOString();
  }, [startsAtLocal]);

  if (!showProposeModal) return null;

  const resetForm = () => {
    setTitle("");
    setAbstract("");
    setHostEmail("");
    setStartsAtLocal(defaultStartsAtLocal());
    setPublishAs("upcoming");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-[#141820] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-orange-400">
              24/7 Global Programming
            </span>
            <h3 className="mt-0.5 text-lg font-bold">
              {mode === "core_host"
                ? "Create a Host Session"
                : "Propose a Live Discussion Session"}
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              {mode === "core_host"
                ? "Core-host path publishes immediately as upcoming or live (manual calendar v1)."
                : (
                  <>
                    Community proposals land as{" "}
                    <code className="text-orange-300">pending_review</code> and
                    stay off the public calendar until a core host approves.
                  </>
                )}
            </p>
          </div>
          <button
            type="button"
            onClick={closeProposeModal}
            className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
            aria-label="Close"
          >
            <XIcon />
          </button>
        </div>

        <div className="mt-3 flex rounded-xl border border-slate-800 bg-[#0B0D11] p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode("community")}
            className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-medium transition ${
              mode === "community"
                ? "bg-slate-800 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Community propose
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canCoreCreate) {
                showToast(
                  "Sign in with a host magic-link to use core-host create.",
                );
                return;
              }
              setMode("core_host");
            }}
            className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-medium transition ${
              mode === "core_host"
                ? "bg-orange-500/20 text-orange-300"
                : canCoreCreate
                  ? "text-slate-400 hover:text-slate-200"
                  : "cursor-not-allowed text-slate-600"
            }`}
            title={
              canCoreCreate
                ? "Publish immediately as upcoming or live"
                : "Requires host magic-link sign-in"
            }
          >
            Core host create
          </button>
        </div>

        {!canCoreCreate ? (
          <p className="mt-2 text-[11px] text-slate-500">
            Core-host create is gated behind host magic-link sign-in (header →
            Host sign in). Listeners can still propose as community.
          </p>
        ) : null}

        {mode === "core_host" && supabaseMode === "supabase" ? (
          <p className="mt-2 text-[11px] text-slate-500">
            Requires <code className="text-slate-400">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
            on the server for writes against Postgres.
          </p>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitting(true);
            const done = () => {
              resetForm();
              setSubmitting(false);
            };
            const fail = (err: unknown) => {
              setSubmitting(false);
              showToast(
                err instanceof Error ? err.message : "Session create failed",
              );
            };

            if (mode === "core_host") {
              if (!startsAtIso) {
                setSubmitting(false);
                showToast("Pick a valid start time.");
                return;
              }
              void submitCoreHostSession({
                title,
                category,
                durationMin,
                startsAt: startsAtIso,
                hostName,
                hostEmail,
                abstract,
                status: publishAs,
                hostRole: "Core Session Host",
              })
                .then(done)
                .catch(fail);
              return;
            }

            void submitProposeSession({
              title,
              category,
              durationMin,
              utcHour,
              hostName,
              hostEmail,
              abstract,
            })
              .then(done)
              .catch(fail);
          }}
          className="mt-4 space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium">
              Discussion Topic Headline *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Formal Verification for AI-Generated Systems Code"
              className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs text-white outline-none"
              >
                <option value="AI Research">AI Research</option>
                <option value="Systems Engineering">Systems Engineering</option>
                <option value="Policy & Law">Policy & Law</option>
                <option value="Realtime Web">Realtime Web</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Duration</label>
              <select
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs text-white outline-none"
              >
                <option value={30}>30 Minutes</option>
                <option value={60}>60 Minutes</option>
                <option value={90}>90 Minutes</option>
              </select>
            </div>
            {mode === "community" ? (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  UTC Slot Today
                </label>
                <select
                  value={utcHour}
                  onChange={(e) => setUtcHour(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs text-white outline-none"
                >
                  <option value={9}>09:00 UTC</option>
                  <option value={13}>13:00 UTC</option>
                  <option value={17}>17:00 UTC</option>
                  <option value={21}>21:00 UTC</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Publish as
                </label>
                <select
                  value={publishAs}
                  onChange={(e) =>
                    setPublishAs(e.target.value as "upcoming" | "live")
                  }
                  className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="live">Live now</option>
                </select>
              </div>
            )}
          </div>

          {mode === "core_host" ? (
            <div>
              <label className="mb-1 block text-xs font-medium">
                Scheduled start (local) *
              </label>
              <input
                type="datetime-local"
                required
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
              <p className="mt-1 font-mono text-[10px] text-slate-500">
                Stored as UTC ISO for the sessions calendar
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Lead Host Name *
              </label>
              <input
                type="text"
                required
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="Your Name"
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Contact Email *
              </label>
              <input
                type="email"
                required
                value={hostEmail}
                onChange={(e) => setHostEmail(e.target.value)}
                placeholder="host@domain.com"
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Session Abstract & Key Questions
            </label>
            <textarea
              rows={2}
              value={abstract}
              onChange={(e) => setAbstract(e.target.value)}
              placeholder="Outline the core thesis and who should request to speak..."
              className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeProposeModal}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-orange-500 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {submitting
                ? "Saving…"
                : mode === "core_host"
                  ? "Create Session"
                  : "Submit for host review"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
