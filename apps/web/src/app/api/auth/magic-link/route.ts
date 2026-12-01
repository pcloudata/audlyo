import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

/**
 * Host / speaker magic-link hook (Supabase Auth OTP).
 * When Supabase env is unset → { sent: true, mock: true }.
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
    const result = await sb.requestHostMagicLink(email);
    return NextResponse.json({
      mode: sb.mode,
      ...result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "magic-link failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
