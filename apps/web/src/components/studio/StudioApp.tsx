"use client";

import { StudioProvider, useStudio } from "@/lib/studio-store";
import { Discovery } from "./Discovery";
import { HostDemoPill } from "./HostControls";
import { JoinGate } from "./JoinGate";
import { LiveRoom } from "./LiveRoom";
import { MiniPlayer } from "./MiniPlayer";
import { ProposeModal } from "./ProposeModal";
import { RemindEmailModal } from "./RemindEmailModal";
import { SpeakDrawer } from "./SpeakDrawer";
import { StudioHeader } from "./StudioHeader";
import { Toast } from "./Toast";

function StudioShell() {
  const { subView } = useStudio();

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D11] text-slate-100">
      <StudioHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6">
        {subView === "room" ? <LiveRoom /> : <Discovery />}
      </main>
      <MiniPlayer />
      <JoinGate />
      <SpeakDrawer />
      <ProposeModal />
      <RemindEmailModal />
      <HostDemoPill />
      <Toast />
    </div>
  );
}

export function StudioApp() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}
