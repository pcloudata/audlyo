import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Core-host approve path: pending_review → upcoming (or live if asLive).
 * Requires SUPABASE_SERVICE_ROLE_KEY when wired to Supabase.
 */
export async function POST(req: Request, ctx: Ctx) {
  try {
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
      approvedByHostId,
    });
    return NextResponse.json({ mode: sb.mode, session });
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
