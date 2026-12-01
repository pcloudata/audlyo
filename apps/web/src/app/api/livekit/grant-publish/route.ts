import { NextResponse } from "next/server";
import {
  readLiveKitEnvFromProcess,
  setParticipantPublish,
} from "@audlyo/livekit";

export const runtime = "nodejs";

/**
 * Host path: grant/revoke mic publish via LiveKit RoomService.
 * Call after UI host approves a raised hand.
 */
export async function POST(request: Request) {
  let body: {
    roomId?: string;
    identity?: string;
    canPublish?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const roomId = body.roomId?.trim();
  const identity = body.identity?.trim();
  const canPublish = Boolean(body.canPublish);

  if (!roomId || !identity) {
    return NextResponse.json(
      { error: "roomId and identity are required" },
      { status: 400 },
    );
  }

  const env = readLiveKitEnvFromProcess();
  const result = await setParticipantPublish(env, roomId, identity, canPublish);

  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
