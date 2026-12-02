import { NextResponse } from "next/server";
import type { ReminderInput } from "@audlyo/shared";
import {
  remindMailMode,
  sendReminderConfirmationEmail,
} from "@/lib/remind-mail";
import { getServerSupabase } from "@/lib/supabase-server";
import { formatScheduleTime } from "@/lib/utils";

export const runtime = "nodejs";

function client() {
  return getServerSupabase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Set Remind Me for a session + email; send confirmation when Resend is configured. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ReminderInput;
    const email = body?.email?.trim() ?? "";
    if (!body?.sessionId || !email) {
      return NextResponse.json(
        { error: "sessionId and email are required" },
        { status: 400 },
      );
    }
    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "a valid email is required" },
        { status: 400 },
      );
    }

    const sb = client();
    const session = await sb.getSession(body.sessionId);
    if (!session) {
      return NextResponse.json(
        { error: "session not found" },
        { status: 404 },
      );
    }

    const result = await sb.setReminder({
      sessionId: body.sessionId,
      email,
    });

    const when = `${formatScheduleTime(session, "UTC")} · ${session.dayLabel}`;
    const mail = await sendReminderConfirmationEmail({
      to: email,
      sessionTitle: session.title,
      sessionWhen: when,
      sessionId: session.id,
      category: session.category,
      hostName: session.hostName,
    });

    return NextResponse.json({
      mode: sb.mode,
      reminded: result.reminded,
      emailed: mail.sent,
      mailMode: mail.mode,
      ...(mail.error ? { mailError: mail.error } : {}),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "set reminder failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Clear Remind Me — query: sessionId + email (email required for durable clear). */
export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const sessionId = url.searchParams.get("sessionId");
    const email = url.searchParams.get("email")?.trim() ?? "";
    if (!sessionId) {
      return NextResponse.json(
        { error: "sessionId is required" },
        { status: 400 },
      );
    }
    if (!email) {
      return NextResponse.json(
        { error: "email is required to clear a reminder" },
        { status: 400 },
      );
    }
    const sb = client();
    const result = await sb.clearReminder(sessionId, email);
    return NextResponse.json({
      mode: sb.mode,
      ...result,
      mailMode: remindMailMode(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "clear reminder failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
