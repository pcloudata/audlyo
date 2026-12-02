import { createClient } from "@supabase/supabase-js";
import {
  authCallbackUrl,
  isSupabaseConfigured,
  readSupabaseEnvFromProcess,
} from "@audlyo/supabase";
import { NextResponse } from "next/server";
import { resolveAppOrigin } from "@/lib/app-url";
import {
  applyClearHostAuthCookies,
  applyMockHostSession,
  applySupabaseAuthCookies,
} from "@/lib/host-auth";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

/**
 * Supabase Auth redirect target for magic-link.
 * Handles `?code=` (PKCE) and `?token_hash=&type=` (OTP verify).
 * Allow-list this path in Supabase Auth → URL Configuration.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = resolveAppOrigin(req);
  const nextPath = url.searchParams.get("next") || "/";
  const redirectTo = new URL(nextPath, origin);

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const errorDescription =
    url.searchParams.get("error_description") ||
    url.searchParams.get("error");

  if (errorDescription) {
    redirectTo.searchParams.set("authError", errorDescription);
    return NextResponse.redirect(redirectTo);
  }

  const env = readSupabaseEnvFromProcess();

  // Honest mock path: no Supabase keys → establish mock host if email provided
  if (!isSupabaseConfigured(env)) {
    redirectTo.searchParams.set("authMock", "1");
    const res = NextResponse.redirect(redirectTo);
    const email = url.searchParams.get("email")?.trim();
    if (email) {
      const sb = getServerSupabase();
      const host = await sb.findHostByEmail(email);
      if (host) applyMockHostSession(res, host);
    }
    return res;
  }

  if (!env.url || !env.anonKey) {
    redirectTo.searchParams.set("authError", "Supabase Auth is not configured");
    return NextResponse.redirect(redirectTo);
  }

  const client = createClient(env.url, env.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });

  try {
    if (code) {
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (error || !data.session) {
        redirectTo.searchParams.set(
          "authError",
          error?.message || "Could not exchange auth code",
        );
        return NextResponse.redirect(redirectTo);
      }
      const res = NextResponse.redirect(redirectTo);
      applySupabaseAuthCookies(res, {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresIn: data.session.expires_in,
      });
      await linkHostIfPresent(
        data.session.user.id,
        data.session.user.email ?? undefined,
      );
      return res;
    }

    if (tokenHash && type) {
      const { data, error } = await client.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as "email" | "magiclink",
      });
      if (error || !data.session) {
        redirectTo.searchParams.set(
          "authError",
          error?.message || "Could not verify magic link",
        );
        return NextResponse.redirect(redirectTo);
      }
      const res = NextResponse.redirect(redirectTo);
      applySupabaseAuthCookies(res, {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresIn: data.session.expires_in,
      });
      await linkHostIfPresent(
        data.session.user.id,
        data.session.user.email ?? undefined,
      );
      return res;
    }

    redirectTo.searchParams.set(
      "authError",
      "Missing auth code. Ensure Supabase redirect URL is " +
        authCallbackUrl(origin),
    );
    const res = NextResponse.redirect(redirectTo);
    applyClearHostAuthCookies(res);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "auth callback failed";
    redirectTo.searchParams.set("authError", message);
    return NextResponse.redirect(redirectTo);
  }
}

async function linkHostIfPresent(userId: string, email?: string) {
  const sb = getServerSupabase();
  const host =
    (await sb.findHostByAuthUserId(userId)) ||
    (email ? await sb.findHostByEmail(email) : null);
  if (host && !host.authUserId) {
    await sb.linkHostAuthUser(host.id, userId);
  }
}
