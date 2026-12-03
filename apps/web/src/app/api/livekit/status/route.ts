import { NextResponse } from "next/server";
import {
  diagnoseCaptionsConfig,
  diagnoseLiveKitConfig,
  probeLiveKitCredentials,
  readCaptionsEnvFromProcess,
  readLiveKitEnvWithMeta,
} from "@audlyo/livekit";

export const runtime = "nodejs";

/**
 * Safe status probe — never returns secrets.
 * When server credentials are present, mints a short-lived join JWT and
 * hits LiveKit Cloud `/rtc/validate` (same check as client join), then
 * RoomService listRooms. Surfaces secret mismatch as mode=misconfig.
 * Captions block reports Inference STT agent enablement honestly.
 */
export async function GET() {
  const { livekit: env, apiSecretHadWrappingQuotes } = readLiveKitEnvWithMeta();
  const diagnosis = diagnoseLiveKitConfig(env, { apiSecretHadWrappingQuotes });
  const captions = diagnoseCaptionsConfig(env, readCaptionsEnvFromProcess());

  let credentialsOk: boolean | null = null;
  let credentialsReason: string | null = null;
  let credentialsCode: string | null = null;
  let credentialsHttpStatus: number | null = null;
  let roomServiceOk: boolean | null = null;
  let mode = diagnosis.mode;

  if (diagnosis.configured && diagnosis.mode === "livekit") {
    const probe = await probeLiveKitCredentials(env);
    credentialsOk = probe.ok;
    credentialsReason = probe.reason;
    credentialsCode = probe.code;
    credentialsHttpStatus = probe.httpStatus;
    roomServiceOk = probe.roomServiceOk;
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
    apiKeyLen: diagnosis.apiKeyLen,
    apiSecretLen: diagnosis.apiSecretLen,
    apiSecretHadWrappingQuotes: diagnosis.apiSecretHadWrappingQuotes,
    credentialsOk,
    credentialsCode,
    credentialsReason,
    credentialsHttpStatus,
    roomServiceOk,
    captions: {
      mode: captions.mode,
      enabled: captions.enabled,
      agentName: captions.agentName,
      sttModel: captions.sttModel,
      sttLanguage: captions.sttLanguage,
      livekitConfigured: captions.livekitConfigured,
      reason: captions.reason,
      provider: "livekit-inference",
      model: "deepgram/nova-3",
      ephemeral: true,
      archive: false,
    },
  });
}
