import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  diagnoseLiveKitConfig,
  isLiveKitServerConfigured,
  liveKitWsUrl,
  readLiveKitEnvFromProcess,
} from "./env.ts";

describe("readLiveKitEnvFromProcess", () => {
  it("trims whitespace and drops blank values", () => {
    const env = readLiveKitEnvFromProcess({
      LIVEKIT_URL: "  wss://a.livekit.cloud  ",
      LIVEKIT_API_KEY: " APIabc ",
      LIVEKIT_API_SECRET: "   ",
      NEXT_PUBLIC_LIVEKIT_URL: "",
    });
    assert.equal(env.url, "wss://a.livekit.cloud");
    assert.equal(env.apiKey, "APIabc");
    assert.equal(env.apiSecret, undefined);
    assert.equal(env.publicUrl, undefined);
  });
});

describe("isLiveKitServerConfigured", () => {
  it("requires credentials — public URL alone is not enough", () => {
    assert.equal(
      isLiveKitServerConfigured({
        publicUrl: "wss://a.livekit.cloud",
      }),
      false,
    );
    assert.equal(
      isLiveKitServerConfigured({
        url: "wss://a.livekit.cloud",
        apiKey: "APIabc",
        apiSecret: "secret",
      }),
      true,
    );
  });
});

describe("diagnoseLiveKitConfig", () => {
  it("returns mock when fully unset", () => {
    const d = diagnoseLiveKitConfig({});
    assert.equal(d.mode, "mock");
    assert.equal(d.configured, false);
  });

  it("returns misconfig when only public URL is set", () => {
    const d = diagnoseLiveKitConfig({
      publicUrl: "wss://a.livekit.cloud",
    });
    assert.equal(d.mode, "misconfig");
    assert.equal(d.configured, false);
    assert.ok(d.missing.includes("LIVEKIT_API_KEY"));
    assert.ok(d.missing.includes("LIVEKIT_API_SECRET"));
  });

  it("returns misconfig when URL hosts disagree", () => {
    const d = diagnoseLiveKitConfig({
      url: "wss://project-a.livekit.cloud",
      publicUrl: "wss://project-b.livekit.cloud",
      apiKey: "APIabc",
      apiSecret: "secret",
    });
    assert.equal(d.mode, "misconfig");
    assert.equal(d.urlHostsMatch, false);
    assert.equal(d.serverUrlHost, "project-a.livekit.cloud");
    assert.equal(d.publicUrlHost, "project-b.livekit.cloud");
  });

  it("returns livekit when server URL + keys align", () => {
    const d = diagnoseLiveKitConfig({
      url: "wss://project-a.livekit.cloud",
      publicUrl: "wss://project-a.livekit.cloud",
      apiKey: "APIabcdef",
      apiSecret: "secret",
    });
    assert.equal(d.mode, "livekit");
    assert.equal(d.configured, true);
    assert.equal(d.urlHostsMatch, true);
    assert.equal(d.apiKeyPrefix, "APIabcde");
  });
});

describe("liveKitWsUrl", () => {
  it("prefers LIVEKIT_URL over NEXT_PUBLIC so tokens target the keyed project", () => {
    assert.equal(
      liveKitWsUrl({
        url: "wss://server.livekit.cloud",
        publicUrl: "wss://public.livekit.cloud",
      }),
      "wss://server.livekit.cloud",
    );
  });
});
