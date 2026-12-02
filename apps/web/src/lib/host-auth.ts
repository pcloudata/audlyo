import { createClient } from "@supabase/supabase-js";
import {
  readSupabaseEnvFromProcess,
  isSupabaseConfigured,
  type HostProfile,
} from "@audlyo/supabase";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getServerSupabase } from "./supabase-server";

const ACCESS_COOKIE = "audlyo_sb_access";
const REFRESH_COOKIE = "audlyo_sb_refresh";
const MOCK_COOKIE = "audlyo_host_mock";

const COOKIE_BASE = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};

export interface HostAuthSession {
  mode: "mock" | "supabase";
  email: string;
  userId: string | null;
  host: HostProfile | null;
  /** host or core_host — can run Studio host controls + create/approve */
  canHost: boolean;
  /** core_host only (UI label); create/approve still allow canHost */
  canCoreHost: boolean;
}

function profileCapabilities(host: HostProfile | null): {
  canHost: boolean;
  canCoreHost: boolean;
} {
  if (!host) return { canHost: false, canCoreHost: false };
  const canHost = host.role === "host" || host.role === "core_host";
  return { canHost, canCoreHost: host.role === "core_host" };
}

export function hostAuthCookieNames() {
  return {
    access: ACCESS_COOKIE,
    refresh: REFRESH_COOKIE,
    mock: MOCK_COOKIE,
  };
}

type CookieWriter = {
  set: (
    name: string,
    value: string,
    options: typeof COOKIE_BASE & { maxAge?: number },
  ) => void;
  delete: (name: string) => void;
};

async function jarWriter(): Promise<CookieWriter> {
  const jar = await cookies();
  return {
    set: (name, value, options) => jar.set(name, value, options),
    delete: (name) => jar.delete(name),
  };
}

function responseWriter(res: NextResponse): CookieWriter {
  return {
    set: (name, value, options) => res.cookies.set(name, value, options),
    delete: (name) => res.cookies.delete(name),
  };
}

function writeSupabaseAuthCookies(
  writer: CookieWriter,
  tokens: { accessToken: string; refreshToken: string; expiresIn?: number },
) {
  const maxAge = tokens.expiresIn ?? 60 * 60 * 24 * 7;
  writer.set(ACCESS_COOKIE, tokens.accessToken, { ...COOKIE_BASE, maxAge });
  writer.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...COOKIE_BASE,
    maxAge: 60 * 60 * 24 * 30,
  });
  writer.delete(MOCK_COOKIE);
}

function writeMockHostSession(writer: CookieWriter, host: HostProfile) {
  writer.set(MOCK_COOKIE, JSON.stringify(host), {
    ...COOKIE_BASE,
    maxAge: 60 * 60 * 24 * 7,
  });
  writer.delete(ACCESS_COOKIE);
  writer.delete(REFRESH_COOKIE);
}

function clearWriterCookies(writer: CookieWriter) {
  writer.delete(ACCESS_COOKIE);
  writer.delete(REFRESH_COOKIE);
  writer.delete(MOCK_COOKIE);
}

/** Set Supabase Auth tokens into httpOnly cookies. */
export async function setSupabaseAuthCookies(tokens: {
  accessToken: string;
  refreshToken: string;
  expiresIn?: number;
}): Promise<void> {
  writeSupabaseAuthCookies(await jarWriter(), tokens);
}

/** Attach Supabase Auth cookies onto a redirect/response (preferred in callbacks). */
export function applySupabaseAuthCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken: string; expiresIn?: number },
): void {
  writeSupabaseAuthCookies(responseWriter(res), tokens);
}

/** Mock host session cookie (when Supabase Auth is unset). */
export async function setMockHostSession(host: HostProfile): Promise<void> {
  writeMockHostSession(await jarWriter(), host);
}

export function applyMockHostSession(
  res: NextResponse,
  host: HostProfile,
): void {
  writeMockHostSession(responseWriter(res), host);
}

export async function clearHostAuthCookies(): Promise<void> {
  clearWriterCookies(await jarWriter());
}

export function applyClearHostAuthCookies(res: NextResponse): void {
  clearWriterCookies(responseWriter(res));
}

function parseMockCookie(raw: string | undefined): HostProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as HostProfile;
    if (!parsed?.email || !parsed?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Resolve the current host session from cookies.
 * Mock cookie when Supabase unset; JWT cookies when configured.
 * Host powers require a matching `public.hosts` row (mock invents one).
 */
export async function getHostAuthSession(): Promise<HostAuthSession | null> {
  const jar = await cookies();
  const env = readSupabaseEnvFromProcess();
  const sb = getServerSupabase();

  if (!isSupabaseConfigured(env)) {
    const mock = parseMockCookie(jar.get(MOCK_COOKIE)?.value);
    if (!mock) return null;
    const caps = profileCapabilities(mock);
    return {
      mode: "mock",
      email: mock.email,
      userId: mock.authUserId,
      host: mock,
      ...caps,
    };
  }

  const accessToken = jar.get(ACCESS_COOKIE)?.value;
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (!accessToken || !env.url || !env.anonKey) return null;

  const client = createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  let userId: string | null = null;
  let email: string | null = null;

  const { data: userData, error: userErr } =
    await client.auth.getUser(accessToken);
  if (userErr || !userData.user) {
    if (refreshToken) {
      const { data: refreshed, error: refreshErr } =
        await client.auth.refreshSession({ refresh_token: refreshToken });
      if (refreshErr || !refreshed.session) {
        await clearHostAuthCookies();
        return null;
      }
      await setSupabaseAuthCookies({
        accessToken: refreshed.session.access_token,
        refreshToken: refreshed.session.refresh_token,
        expiresIn: refreshed.session.expires_in,
      });
      userId = refreshed.session.user.id;
      email = refreshed.session.user.email ?? null;
    } else {
      await clearHostAuthCookies();
      return null;
    }
  } else {
    userId = userData.user.id;
    email = userData.user.email ?? null;
  }

  if (!email || !userId) return null;

  let host =
    (await sb.findHostByAuthUserId(userId)) ||
    (await sb.findHostByEmail(email));

  if (host && !host.authUserId) {
    const linked = await sb.linkHostAuthUser(host.id, userId);
    if (linked) host = linked;
    else host = { ...host, authUserId: userId };
  }

  const caps = profileCapabilities(host);
  return {
    mode: "supabase",
    email,
    userId,
    host,
    ...caps,
  };
}

/** 401 JSON helper for gated routes. */
export function unauthorizedHostResponse(message = "Host sign-in required") {
  return Response.json(
    { error: message, code: "HOST_AUTH_REQUIRED" },
    { status: 401 },
  );
}

/** 403 when signed in but not a host/core_host row. */
export function forbiddenHostResponse(
  message = "Authenticated user is not a host or core_host",
) {
  return Response.json(
    { error: message, code: "HOST_ROLE_REQUIRED" },
    { status: 403 },
  );
}
