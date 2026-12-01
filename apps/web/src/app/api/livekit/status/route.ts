import { NextResponse } from "next/server";
import {
  isLiveKitServerConfigured,
  liveKitWsUrl,
  readLiveKitEnvFromProcess,
} from "@audlyo/livekit";

export const runtime = "nodejs";

/** Safe status probe — never returns secrets. */
export async function GET() {
  const env = readLiveKitEnvFromProcess();
  const configured = isLiveKitServerConfigured(env);
  return NextResponse.json({
    mode: configured ? "livekit" : "mock",
    configured,
    /** Hostname only for debugging wiring */
    publicUrlHost: configured
      ? (() => {
          try {
            return new URL(liveKitWsUrl(env).replace(/^ws/i, "http")).host;
          } catch {
            return null;
          }
        })()
      : null,
  });
}
