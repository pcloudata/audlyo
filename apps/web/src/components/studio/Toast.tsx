"use client";

import { useStudio } from "@/lib/studio-store";

export function Toast() {
  const { toastMessage } = useStudio();
  if (!toastMessage) return null;
  return (
    <div className="fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-2xl">
      <span className="h-2 w-2 rounded-full bg-emerald-400" />
      <span>{toastMessage}</span>
    </div>
  );
}
