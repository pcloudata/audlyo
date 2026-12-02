import { NextResponse } from "next/server";
import { clearHostAuthCookies } from "@/lib/host-auth";

export const runtime = "nodejs";

/** Clear magic-link host session cookies. */
export async function POST() {
  try {
    await clearHostAuthCookies();
    return NextResponse.json({ signedOut: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "sign-out failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
