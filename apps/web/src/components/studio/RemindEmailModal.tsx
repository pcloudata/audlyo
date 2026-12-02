"use client";

import { useEffect, useState } from "react";
import { useStudio } from "@/lib/studio-store";
import { XIcon } from "./Icons";

export function RemindEmailModal() {
  const {
    pendingRemindSessionId,
    remindEmail,
    cancelRemindEmailPrompt,
    confirmRemindEmail,
  } = useStudio();
  const [email, setEmail] = useState(remindEmail);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (pendingRemindSessionId) {
      setEmail(remindEmail);
      setError(null);
      setSubmitting(false);
    }
  }, [pendingRemindSessionId, remindEmail]);

  if (!pendingRemindSessionId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#141820] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-orange-400">
              Remind Me
            </span>
            <h3 className="mt-0.5 text-lg font-bold">Where should we email you?</h3>
            <p className="mt-1 text-[11px] text-slate-400">
              We save this on this device and send a confirmation when mail is
              configured. No account required.
            </p>
          </div>
          <button
            type="button"
            onClick={cancelRemindEmailPrompt}
            className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
            aria-label="Close"
          >
            <XIcon />
          </button>
        </div>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = email.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
              setError("Enter a valid email address.");
              return;
            }
            setSubmitting(true);
            setError(null);
            void confirmRemindEmail(trimmed)
              .catch((err: unknown) => {
                setError(
                  err instanceof Error ? err.message : "Could not set reminder.",
                );
              })
              .finally(() => setSubmitting(false));
          }}
        >
          <label className="block text-xs text-slate-400">
            Email
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3 py-2.5 text-sm text-white outline-none ring-orange-500/40 placeholder:text-slate-600 focus:ring-2"
            />
          </label>

          {error ? (
            <p className="text-xs text-red-400" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={cancelRemindEmailPrompt}
              className="cursor-pointer rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:border-slate-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {submitting ? "Saving…" : "Set reminder"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
