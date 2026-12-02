import { NextResponse } from "next/server";
import { isRemindMailConfigured, remindMailMode } from "@/lib/remind-mail";
import { getServerSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";

/** Safe Remind Me / mail status (no secrets). */
export async function GET() {
  const sb = getServerSupabase();
  return NextResponse.json({
    mode: sb.mode,
    configured: sb.isConfigured(),
    mailMode: remindMailMode(),
    mailConfigured: isRemindMailConfigured(),
  });
}
