import { NextResponse } from "next/server";
import {
  forbiddenHostResponse,
  getHostAuthSession,
  unauthorizedHostResponse,
} from "@/lib/host-auth";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Core-host approve path: pending_review → upcoming (or live if asLive).
 * Requires magic-link host (or core_host) session.
 * Requires SUPABASE_SERVICE_ROLE_KEY when wired to Supabase.
 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const auth = await getHostAuthSession();
    if (!auth) {
      return unauthorizedHostResponse(
        "Sign in with a host magic-link before approving sessions",
      );
    }
    if (!auth.canHost) {
      return forbiddenHostResponse(
        "Only hosts or core_hosts can approve community proposals",
      );
    }

    const { id } = await ctx.params;
    if (!id) {
      return NextResponse.json({ error: "session id required" }, { status: 400 });
    }
    let asLive = false;
    let approvedByHostId: string | undefined;
    try {
      const body = (await req.json()) as {
        asLive?: boolean;
        approvedByHostId?: string;
      };
      asLive = Boolean(body?.asLive);
      approvedByHostId = body?.approvedByHostId;
    } catch {
      // empty body ok
    }
    const sb = getServerSupabase();
    const session = await sb.approveSession({
      sessionId: id,
      asLive,
      approvedByHostId: approvedByHostId || auth.host?.id,
    });
    return NextResponse.json({
      mode: sb.mode,
      session,
      host: auth.host
        ? { id: auth.host.id, email: auth.host.email, role: auth.host.role }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "approve failed";
    const status = message.includes("SERVICE_ROLE")
      ? 503
      : message.includes("not found")
        ? 404
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
