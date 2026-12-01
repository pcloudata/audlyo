import { NextResponse } from "next/server";
import type { ReminderInput } from "@audlyo/shared";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

function client() {
  return getServerSupabase();
}

/** Set Remind Me for a session + email. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ReminderInput;
    if (!body?.sessionId || !body?.email?.trim()) {
      return NextResponse.json(
        { error: "sessionId and email are required" },
        { status: 400 },
      );
    }
    const sb = client();
    const result = await sb.setReminder({
      sessionId: body.sessionId,
      email: body.email.trim(),
    });
    return NextResponse.json({ mode: sb.mode, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "set reminder failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Clear Remind Me — query: sessionId + optional email. */
export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const sessionId = url.searchParams.get("sessionId");
    const email = url.searchParams.get("email") ?? undefined;
    if (!sessionId) {
      return NextResponse.json(
        { error: "sessionId is required" },
        { status: 400 },
      );
    }
    const sb = client();
    const result = await sb.clearReminder(sessionId, email);
    return NextResponse.json({ mode: sb.mode, ...result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "clear reminder failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
