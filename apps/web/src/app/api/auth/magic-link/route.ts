import { authCallbackUrl } from "@audlyo/supabase";
import { NextResponse } from "next/server";
import { resolveAppOrigin } from "@/lib/app-url";
import { setMockHostSession } from "@/lib/host-auth";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

/**
 * Host / speaker magic-link (Supabase Auth OTP — email only, no social).
 * When Supabase env is unset → { sent: true, mock: true } and sets a mock host cookie.
 * Never invents or returns secrets.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string };
    const email = body?.email?.trim();
    if (!email) {
      return NextResponse.json({ error: "email is required" }, { status: 400 });
    }

    const sb = getServerSupabase();
    const origin = resolveAppOrigin(req);
    const emailRedirectTo = authCallbackUrl(origin);
    const result = await sb.requestHostMagicLink(email, { emailRedirectTo });

    // Honest mock: no email provider — establish host session immediately for local smoke.
    if (result.mock && result.sent) {
      const host = await sb.findHostByEmail(email);
      if (host) await setMockHostSession(host);
    }

    if (!result.sent && result.error) {
      return NextResponse.json(
        {
          mode: sb.mode,
          sent: false,
          mock: false,
          error: result.error,
          emailRedirectTo,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      mode: sb.mode,
      sent: result.sent,
      mock: result.mock,
      emailRedirectTo,
      /** Mock path signs in immediately; real path waits for email click. */
      sessionEstablished: Boolean(result.mock && result.sent),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "magic-link failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
