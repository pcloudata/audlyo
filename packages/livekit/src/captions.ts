import { AgentDispatchClient } from "livekit-server-sdk";
import {
  diagnoseCaptionsConfig,
  isLiveKitServerConfigured,
  liveKitHttpHost,
  readCaptionsEnvFromProcess,
  type CaptionsDispatchResult,
  type CaptionsEnv,
  type LiveKitEnv,
} from "./env";

export {
  DEFAULT_CAPTIONS_AGENT_NAME,
  diagnoseCaptionsConfig,
  readCaptionsEnvFromProcess,
  type CaptionsDispatchResult,
  type CaptionsEnv,
  type CaptionsMode,
  type CaptionsStatus,
} from "./env";

/**
 * Explicitly dispatch the captions agent into a room (idempotent-ish).
 * Skips when captions unset or LiveKit mock. Lists existing dispatches first.
 */
export async function dispatchCaptionsAgent(
  livekit: LiveKitEnv,
  roomName: string,
  captions: CaptionsEnv = readCaptionsEnvFromProcess(),
): Promise<CaptionsDispatchResult> {
  const status = diagnoseCaptionsConfig(livekit, captions);

  if (status.mode === "unset") {
    return {
      ok: true,
      skipped: true,
      mock: !status.livekitConfigured,
      agentName: captions.agentName,
      roomName,
      message: status.reason || "Captions unset — no dispatch.",
    };
  }

  if (status.mode === "misconfig" || !isLiveKitServerConfigured(livekit)) {
    return {
      ok: false,
      skipped: true,
      mock: false,
      agentName: captions.agentName,
      roomName,
      message: status.reason || "LiveKit misconfigured.",
    };
  }

  const client = new AgentDispatchClient(
    liveKitHttpHost(livekit),
    livekit.apiKey!,
    livekit.apiSecret!,
  );

  try {
    const existing = await client.listDispatch(roomName);
    const match = existing.find((d) => d.agentName === captions.agentName);
    if (match) {
      return {
        ok: true,
        skipped: false,
        mock: false,
        agentName: captions.agentName,
        roomName,
        dispatchId: match.id,
        alreadyPresent: true,
        message: "Captions agent already dispatched to this room.",
      };
    }

    const dispatch = await client.createDispatch(roomName, captions.agentName, {
      metadata: JSON.stringify({
        purpose: "live-captions",
        sttModel: captions.sttModel,
        sttLanguage: captions.sttLanguage,
        ephemeral: true,
      }),
    });

    return {
      ok: true,
      skipped: false,
      mock: false,
      agentName: captions.agentName,
      roomName,
      dispatchId: dispatch.id,
      alreadyPresent: false,
      message: "Captions agent dispatched.",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      skipped: false,
      mock: false,
      agentName: captions.agentName,
      roomName,
      message: `Captions dispatch failed: ${message.slice(0, 240)}`,
    };
  }
}
