import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CAPTIONS_AGENT_NAME,
  diagnoseCaptionsConfig,
  readCaptionsEnvFromProcess,
} from "./env.ts";

describe("readCaptionsEnvFromProcess", () => {
  it("defaults to disabled with audlyo-captions agent name", () => {
    const env = readCaptionsEnvFromProcess({});
    assert.equal(env.enabled, false);
    assert.equal(env.agentName, DEFAULT_CAPTIONS_AGENT_NAME);
    assert.equal(env.sttModel, "deepgram/nova-3");
    assert.equal(env.sttLanguage, "en");
  });

  it("enables on true/1/yes/on", () => {
    assert.equal(
      readCaptionsEnvFromProcess({ LIVEKIT_CAPTIONS_ENABLED: "true" }).enabled,
      true,
    );
    assert.equal(
      readCaptionsEnvFromProcess({ LIVEKIT_CAPTIONS_ENABLED: "1" }).enabled,
      true,
    );
    assert.equal(
      readCaptionsEnvFromProcess({ LIVEKIT_CAPTIONS_ENABLED: "yes" }).enabled,
      true,
    );
  });

  it("reads agent name and model overrides", () => {
    const env = readCaptionsEnvFromProcess({
      LIVEKIT_CAPTIONS_ENABLED: "true",
      LIVEKIT_CAPTIONS_AGENT_NAME: "  custom-captions  ",
      LIVEKIT_CAPTIONS_STT_MODEL: "deepgram/nova-3",
      LIVEKIT_CAPTIONS_STT_LANGUAGE: "en",
    });
    assert.equal(env.agentName, "custom-captions");
    assert.equal(env.sttModel, "deepgram/nova-3");
    assert.equal(env.sttLanguage, "en");
  });
});

describe("diagnoseCaptionsConfig", () => {
  const livekitOk = {
    url: "wss://a.livekit.cloud",
    apiKey: "APIabc",
    apiSecret: "secret",
  };

  it("returns unset when captions disabled", () => {
    const status = diagnoseCaptionsConfig(livekitOk, {
      enabled: false,
      agentName: DEFAULT_CAPTIONS_AGENT_NAME,
      sttModel: "deepgram/nova-3",
      sttLanguage: "en",
    });
    assert.equal(status.mode, "unset");
    assert.equal(status.enabled, false);
    assert.equal(status.agentName, null);
    assert.ok(status.reason);
  });

  it("returns misconfig when enabled without LiveKit creds", () => {
    const status = diagnoseCaptionsConfig(
      {},
      {
        enabled: true,
        agentName: DEFAULT_CAPTIONS_AGENT_NAME,
        sttModel: "deepgram/nova-3",
        sttLanguage: "en",
      },
    );
    assert.equal(status.mode, "misconfig");
    assert.equal(status.livekitConfigured, false);
  });

  it("returns enabled when LiveKit + flag set", () => {
    const status = diagnoseCaptionsConfig(livekitOk, {
      enabled: true,
      agentName: DEFAULT_CAPTIONS_AGENT_NAME,
      sttModel: "deepgram/nova-3",
      sttLanguage: "en",
    });
    assert.equal(status.mode, "enabled");
    assert.equal(status.agentName, DEFAULT_CAPTIONS_AGENT_NAME);
    assert.equal(status.reason, null);
  });
});
