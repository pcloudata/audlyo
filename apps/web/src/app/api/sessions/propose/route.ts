import { NextResponse } from "next/server";
import type { ProposeSessionInput } from "@audlyo/shared";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

/** Community propose → pending_review until a core host approves. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ProposeSessionInput;
    if (!body?.title?.trim() || !body?.hostName?.trim()) {
      return NextResponse.json(
        { error: "title and hostName are required" },
        { status: 400 },
      );
    }
    const sb = getServerSupabase();
    const session = await sb.proposeSession({
      title: body.title,
      category: body.category || "Realtime Web",
      durationMin: body.durationMin || 60,
      utcHour: typeof body.utcHour === "number" ? body.utcHour : 12,
      hostName: body.hostName,
      hostEmail: body.hostEmail || "",
      abstract: body.abstract || "",
    });
    return NextResponse.json({ mode: sb.mode, session });
  } catch (err) {
    const message = err instanceof Error ? err.message : "propose failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
