import { NextResponse } from "next/server";
import type { CoreHostCreateSessionInput } from "@audlyo/shared";
import {
  forbiddenHostResponse,
  getHostAuthSession,
  unauthorizedHostResponse,
} from "@/lib/host-auth";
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
 * Core-host create path — requires magic-link host (or core_host) session.
 * Also requires service role when Supabase is configured.
 * Body: CoreHostCreateSessionInput → status live|upcoming immediately.
 */
export async function POST(req: Request) {
  try {
    const auth = await getHostAuthSession();
    if (!auth) {
      return unauthorizedHostResponse(
        "Sign in with a host magic-link before creating a core-host session",
      );
    }
    if (!auth.canHost) {
      return forbiddenHostResponse(
        "Only hosts or core_hosts can create calendar sessions",
      );
    }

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
      hostName: body.hostName || auth.host?.displayName || auth.email,
      hostEmail: body.hostEmail || auth.email,
      hostRole: body.hostRole || auth.host?.title || "Core Session Host",
      abstract: body.abstract,
      status: body.status === "live" ? "live" : "upcoming",
      hostId: body.hostId || auth.host?.id,
      slug: body.slug,
      livekitRoomName: body.livekitRoomName,
    });
    return NextResponse.json({
      mode: sb.mode,
      session,
      host: auth.host
        ? { id: auth.host.id, email: auth.host.email, role: auth.host.role }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create failed";
    const status = message.includes("SERVICE_ROLE") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
