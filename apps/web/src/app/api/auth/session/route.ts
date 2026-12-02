import { NextResponse } from "next/server";
import { getHostAuthSession } from "@/lib/host-auth";

export const runtime = "nodejs";

/** Current magic-link host session (cookie-backed). No secrets. */
export async function GET() {
  try {
    const session = await getHostAuthSession();
    if (!session) {
      return NextResponse.json({ authenticated: false, session: null });
    }
    return NextResponse.json({
      authenticated: true,
      session: {
        mode: session.mode,
        email: session.email,
        userId: session.userId,
        canHost: session.canHost,
        canCoreHost: session.canCoreHost,
        host: session.host
          ? {
              id: session.host.id,
              email: session.host.email,
              displayName: session.host.displayName,
              role: session.host.role,
              title: session.host.title,
            }
          : null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "session failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
