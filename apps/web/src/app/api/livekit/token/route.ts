import { NextResponse } from "next/server";
import type { UserRole } from "@audlyo/shared";
import {
  LiveKitConfigError,
  mintJoinToken,
  readLiveKitEnvFromProcess,
} from "@audlyo/livekit";

export const runtime = "nodejs";

const ROLES: UserRole[] = ["listener", "pending", "speaker"];

export async function POST(request: Request) {
  let body: {
    roomId?: string;
    displayName?: string;
    role?: UserRole;
    identity?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const roomId = body.roomId?.trim();
  const displayName = body.displayName?.trim();
  const role = body.role;

  if (!roomId || !displayName) {
    return NextResponse.json(
      { error: "roomId and displayName are required" },
      { status: 400 },
    );
  }
  if (!role || !ROLES.includes(role)) {
    return NextResponse.json(
      { error: "role must be listener | pending | speaker" },
      { status: 400 },
    );
  }

  const env = readLiveKitEnvFromProcess();

  try {
    const result = await mintJoinToken(env, {
      roomId,
      displayName,
      role,
      identity: body.identity,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof LiveKitConfigError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          missing: err.missing,
          urlHostsMatch: err.urlHostsMatch,
        },
        { status: 503 },
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        error: `LiveKit token mint failed: ${message.slice(0, 200)}`,
        code: "LIVEKIT_MINT_FAILED",
      },
      { status: 502 },
    );
  }
}
