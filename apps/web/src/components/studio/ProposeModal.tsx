"use client";

import { useState } from "react";
import { useStudio } from "@/lib/studio-store";
import { XIcon } from "./Icons";

export function ProposeModal() {
  const {
    showProposeModal,
    closeProposeModal,
    submitProposeSession,
    userName,
  } = useStudio();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("AI Research");
  const [durationMin, setDurationMin] = useState(60);
  const [utcHour, setUtcHour] = useState(13);
  const [hostName, setHostName] = useState(userName || "");
  const [hostEmail, setHostEmail] = useState("");
  const [abstract, setAbstract] = useState("");

  if (!showProposeModal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-[#141820] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-orange-400">
              24/7 Global Programming
            </span>
            <h3 className="mt-0.5 text-lg font-bold">
              Propose a Live Discussion Session
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Community proposals land as <code className="text-orange-300">pending_review</code> until a core host approves.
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitProposeSession({
              title,
              category,
              durationMin,
              utcHour,
              hostName,
              hostEmail,
              abstract,
            }).then(() => {
              setTitle("");
              setAbstract("");
              setHostEmail("");
            });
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
              </select>
            </div>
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
          </div>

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
              className="cursor-pointer rounded-xl bg-orange-500 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-600"
            >
              Publish to Schedule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
