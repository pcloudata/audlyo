import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  diagnoseLiveKitConfig,
  hasWrappingQuotes,
  isLiveKitServerConfigured,
  liveKitWsUrl,
  readLiveKitEnvFromProcess,
  readLiveKitEnvWithMeta,
  sanitizeEnvValue,
} from "./env.ts";

describe("sanitizeEnvValue", () => {
  it("trims whitespace and drops blank values", () => {
    assert.equal(sanitizeEnvValue("  wss://a.livekit.cloud  "), "wss://a.livekit.cloud");
    assert.equal(sanitizeEnvValue("   "), undefined);
    assert.equal(sanitizeEnvValue(undefined), undefined);
  });

  it("strips matching wrapping quotes from .env / Vercel pastes", () => {
    assert.equal(sanitizeEnvValue('"APIabc"'), "APIabc");
    assert.equal(sanitizeEnvValue("'secret-value'"), "secret-value");
    assert.equal(sanitizeEnvValue('  "secret"  '), "secret");
  });

  it("strips BOM / CR / zero-width characters", () => {
    assert.equal(sanitizeEnvValue("\uFEFFAPIabc\r"), "APIabc");
    assert.equal(sanitizeEnvValue("API\u200Bkey"), "APIkey");
  });
});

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

  it("strips wrapping quotes and reports them via readLiveKitEnvWithMeta", () => {
    const { livekit, apiSecretHadWrappingQuotes } = readLiveKitEnvWithMeta({
      LIVEKIT_URL: "wss://a.livekit.cloud",
      LIVEKIT_API_KEY: '"APIabc"',
      LIVEKIT_API_SECRET: "'supersecret'",
    });
    assert.equal(livekit.apiKey, "APIabc");
    assert.equal(livekit.apiSecret, "supersecret");
    assert.equal(apiSecretHadWrappingQuotes, true);
    assert.equal(hasWrappingQuotes('"x"'), true);
    assert.equal(hasWrappingQuotes("x"), false);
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
    assert.equal(d.apiKeyLen, null);
    assert.equal(d.apiSecretLen, null);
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

  it("returns livekit when server URL + keys align and reports lengths", () => {
    const d = diagnoseLiveKitConfig(
      {
        url: "wss://project-a.livekit.cloud",
        publicUrl: "wss://project-a.livekit.cloud",
        apiKey: "APIabcdef",
        apiSecret: "secret-value-here",
      },
      { apiSecretHadWrappingQuotes: true },
    );
    assert.equal(d.mode, "livekit");
    assert.equal(d.configured, true);
    assert.equal(d.urlHostsMatch, true);
    assert.equal(d.apiKeyPrefix, "APIabcde");
    assert.equal(d.apiKeyLen, 9);
    assert.equal(d.apiSecretLen, 17);
    assert.equal(d.apiSecretHadWrappingQuotes, true);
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
