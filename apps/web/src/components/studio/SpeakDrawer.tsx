"use client";

import { useState } from "react";
import { useStudio } from "@/lib/studio-store";
import { XIcon } from "./Icons";

export function SpeakDrawer() {
  const {
    showSpeakDrawer,
    closeSpeakDrawer,
    speakTargetTitle,
    userName,
    submitSpeakerRequest,
  } = useStudio();
  const [name, setName] = useState(userName || "");
  const [email, setEmail] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [pitch, setPitch] = useState("");

  if (!showSpeakDrawer) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-slate-800 bg-[#141820] p-6 text-slate-100 shadow-2xl">
        <div>
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                Step-Up Verification
              </span>
              <h3 className="mt-0.5 text-lg font-bold">
                Request Mic / Speaker Spot
              </h3>
            </div>
            <button
              type="button"
              onClick={closeSpeakDrawer}
              className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
              aria-label="Close"
            >
              <XIcon />
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-xs text-slate-300">
            <div className="mb-0.5 font-mono text-[10px] uppercase opacity-65">
              Session
            </div>
            <div className="font-semibold">{speakTargetTitle}</div>
          </div>

          <p className="mt-3 text-xs leading-relaxed opacity-75">
            Listeners stay anonymous with a display name. To keep discussions
            high-signal and compliant, speakers share a verified contact & brief
            context for host approval.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitSpeakerRequest({ name, email, profileUrl, pitch });
              setEmail("");
              setProfileUrl("");
              setPitch("");
            }}
            className="mt-5 space-y-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium">
                Full Name / Display Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Jordan Patel"
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Work or Academic Email *{" "}
                <span className="opacity-60">(for OTP mic pass)</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@research-lab.org"
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                LinkedIn, X, or GitHub URL
              </label>
              <input
                type="url"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder="https://linkedin.com/in/jordanpatel"
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                1-Line Topic Contribution *
              </label>
              <textarea
                rows={3}
                required
                value={pitch}
                onChange={(e) => setPitch(e.target.value)}
                placeholder="I'd like to share empirical findings on inference latency across multi-region clusters."
                className="w-full rounded-xl border border-slate-700 bg-[#0B0D11] px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full cursor-pointer rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition hover:bg-orange-600"
            >
              Raise Hand & Send to Host
            </button>
          </form>
        </div>

        <div className="mt-6 border-t border-slate-800 pt-4 text-[11px] opacity-65">
          Audio is moderated live. Hosts can mute or return speakers to the
          audience at any time.
        </div>
      </div>
    </div>
  );
}
