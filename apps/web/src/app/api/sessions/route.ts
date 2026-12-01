import { NextResponse } from "next/server";
import type { CoreHostCreateSessionInput } from "@audlyo/shared";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

function client() {
  return getServerSupabase();
}

/** Discovery calendar: upcoming + pending_review (mock seed when env unset). */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const remindEmail = url.searchParams.get("email") ?? undefined;
    const includeLive = url.searchParams.get("live") === "1";
    const sb = client();
    const upcoming = await sb.listUpcoming({ remindEmail });
    const live = includeLive ? await sb.listLive() : [];
    return NextResponse.json({
      mode: sb.mode,
      upcoming,
      live,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "list failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Core-host create path — requires service role when Supabase is configured.
 * Body: CoreHostCreateSessionInput → status live|upcoming immediately.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CoreHostCreateSessionInput;
    if (!body?.title?.trim() || !body?.hostName?.trim() || !body?.startsAt) {
      return NextResponse.json(
        { error: "title, hostName, and startsAt are required" },
        { status: 400 },
      );
    }
    const sb = client();
    const session = await sb.createSessionAsCoreHost({
      title: body.title,
      category: body.category || "Realtime Web",
      durationMin: body.durationMin || 60,
      startsAt: body.startsAt,
      hostName: body.hostName,
      hostEmail: body.hostEmail || "",
      hostRole: body.hostRole,
      abstract: body.abstract,
      status: body.status === "live" ? "live" : "upcoming",
      hostId: body.hostId,
      slug: body.slug,
      livekitRoomName: body.livekitRoomName,
    });
    return NextResponse.json({ mode: sb.mode, session });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create failed";
    const status = message.includes("SERVICE_ROLE") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
