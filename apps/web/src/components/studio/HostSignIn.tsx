"use client";

import { useState } from "react";
import { useStudio } from "@/lib/studio-store";

/** Compact magic-link host sign-in (email only — no Google/GitHub). */
export function HostSignIn() {
  const {
    hostSession,
    hostAuthLoading,
    requestHostMagicLink,
    signOutHost,
    showToast,
  } = useStudio();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  if (hostAuthLoading) {
    return (
      <span className="hidden font-mono text-[10px] text-slate-600 sm:inline">
        Host…
      </span>
    );
  }

  if (hostSession?.canHost) {
    return (
      <div className="flex items-center gap-1.5">
        <span
          className="hidden max-w-[10rem] truncate rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10px] text-emerald-300 sm:inline"
          title={`${hostSession.email} (${hostSession.host?.role || "host"})`}
        >
          {hostSession.host?.displayName || hostSession.email}
          {hostSession.mode === "mock" ? " · mock" : ""}
        </span>
        <button
          type="button"
          onClick={() => {
            void signOutHost().catch((err: unknown) =>
              showToast(err instanceof Error ? err.message : "Sign-out failed"),
            );
          }}
          className="cursor-pointer rounded-xl border border-slate-700 bg-[#141820] px-2.5 py-1.5 text-[10px] font-medium text-slate-300 hover:border-slate-500"
        >
          Sign out
        </button>
      </div>
    );
  }

  if (hostSession && !hostSession.canHost) {
    return (
      <div className="flex items-center gap-1.5">
        <span
          className="hidden max-w-[9rem] truncate rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[10px] text-amber-300 sm:inline"
          title="Signed in but not listed in hosts"
        >
          {hostSession.email} · no host row
        </span>
        <button
          type="button"
          onClick={() => {
            void signOutHost().catch((err: unknown) =>
              showToast(err instanceof Error ? err.message : "Sign-out failed"),
            );
          }}
          className="cursor-pointer rounded-xl border border-slate-700 bg-[#141820] px-2.5 py-1.5 text-[10px] font-medium text-slate-300 hover:border-slate-500"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="cursor-pointer rounded-xl border border-slate-700 bg-[#141820] px-3 py-2 text-xs font-medium text-slate-200 hover:border-orange-500/50"
      >
        Host sign in
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-slate-700 bg-[#141820] p-3 shadow-xl">
          <p className="text-[11px] text-slate-400">
            Email magic-link only. Listeners stay account-light (display name).
          </p>
          <form
            className="mt-2 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = email.trim();
              if (!trimmed) return;
              setBusy(true);
              void requestHostMagicLink(trimmed)
                .then(() => {
                  setOpen(false);
                  setEmail("");
                })
                .catch((err: unknown) =>
                  showToast(
                    err instanceof Error ? err.message : "Magic-link failed",
                  ),
                )
                .finally(() => setBusy(false));
            }}
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="host@example.com"
              className="w-full rounded-lg border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs text-white outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full cursor-pointer rounded-lg bg-orange-500 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {busy ? "Sending…" : "Send magic link"}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
