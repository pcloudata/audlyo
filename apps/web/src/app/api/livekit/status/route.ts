import { NextResponse } from "next/server";
import {
  diagnoseLiveKitConfig,
  probeLiveKitCredentials,
  readLiveKitEnvFromProcess,
} from "@audlyo/livekit";

export const runtime = "nodejs";

/**
 * Safe status probe — never returns secrets.
 * When server credentials are present, probes RoomService so a
 * URL/key/secret project mismatch surfaces as mode=misconfig.
 */
export async function GET() {
  const env = readLiveKitEnvFromProcess();
  const diagnosis = diagnoseLiveKitConfig(env);

  let credentialsOk: boolean | null = null;
  let credentialsReason: string | null = null;
  let mode = diagnosis.mode;

  if (diagnosis.configured && diagnosis.mode === "livekit") {
    const probe = await probeLiveKitCredentials(env);
    credentialsOk = probe.ok;
    credentialsReason = probe.reason;
    if (probe.ok === false) {
      mode = "misconfig";
    }
  }

  return NextResponse.json({
    mode,
    configured: diagnosis.configured,
    missing: diagnosis.missing,
    serverUrlHost: diagnosis.serverUrlHost,
    publicUrlHost: diagnosis.publicUrlHost,
    urlHostsMatch: diagnosis.urlHostsMatch,
    apiKeyPrefix: diagnosis.apiKeyPrefix,
    credentialsOk,
    credentialsReason,
  });
}
