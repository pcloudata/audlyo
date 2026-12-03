"""Audlyo live captions agent — LiveKit Inference + Deepgram Nova-3 (EN).

Ephemeral only: publishes partial + final captions to the room via
`lk.transcription` text streams. Does not persist transcripts.

Dispatch name: audlyo-captions (override with LIVEKIT_CAPTIONS_AGENT_NAME).
Requires LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET from the same
LiveKit Cloud project. No separate Deepgram API key (Inference path).
"""

from __future__ import annotations

import asyncio
import json
import logging
import os

from dotenv import load_dotenv

from livekit import rtc
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    AutoSubscribe,
    JobContext,
    StopResponse,
    cli,
    inference,
    llm,
    room_io,
    utils,
)

load_dotenv()

logger = logging.getLogger("audlyo-captions")

AGENT_NAME = os.getenv("LIVEKIT_CAPTIONS_AGENT_NAME", "audlyo-captions").strip() or "audlyo-captions"
STT_MODEL = os.getenv("LIVEKIT_CAPTIONS_STT_MODEL", "deepgram/nova-3").strip() or "deepgram/nova-3"
STT_LANGUAGE = os.getenv("LIVEKIT_CAPTIONS_STT_LANGUAGE", "en").strip() or "en"


class CaptionsTranscriber(Agent):
    """STT-only agent for one remote speaker/publish track."""

    def __init__(self, *, participant_identity: str):
        super().__init__(
            instructions="not-needed",
            stt=inference.STT(
                model=STT_MODEL,
                language=STT_LANGUAGE,
                extra_kwargs={
                    "interim_results": True,
                    "punctuate": True,
                    "endpointing": 25,
                },
            ),
        )
        self.participant_identity = participant_identity

    async def on_user_turn_completed(
        self, chat_ctx: llm.ChatContext, new_message: llm.ChatMessage
    ):
        # Captions fan out via RoomIO text output — never speak / never archive.
        text = new_message.text_content
        if text:
            logger.info("%s -> %s", self.participant_identity, text)
        raise StopResponse()


def _parse_role(participant: rtc.RemoteParticipant) -> str | None:
    raw = participant.metadata or ""
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return None
    role = data.get("role")
    return role if isinstance(role, str) else None


def _is_agent(participant: rtc.RemoteParticipant) -> bool:
    kind = getattr(participant, "kind", None)
    agent_kind = getattr(rtc.ParticipantKind, "PARTICIPANT_KIND_AGENT", None)
    if agent_kind is not None and kind == agent_kind:
        return True
    identity = (participant.identity or "").lower()
    return identity.startswith("agent-") or "audlyo-captions" in identity


def _has_audio_publication(participant: rtc.RemoteParticipant) -> bool:
    for pub in participant.track_publications.values():
        if pub.kind == rtc.TrackKind.KIND_AUDIO:
            return True
    return False


def _can_publish(participant: rtc.RemoteParticipant) -> bool:
    perms = getattr(participant, "permissions", None)
    if perms is None:
        return False
    return bool(getattr(perms, "can_publish", False))


def should_transcribe(participant: rtc.RemoteParticipant) -> bool:
    """Only speaker/publish tracks — not every listener (spoken-minute cost)."""
    if _is_agent(participant):
        return False
    role = _parse_role(participant)
    if role == "speaker":
        return True
    if _can_publish(participant):
        return True
    if _has_audio_publication(participant):
        return True
    return False


class MultiSpeakerCaptions:
    """One AgentSession per publishing speaker; fan captions to the room."""

    def __init__(self, ctx: JobContext):
        self.ctx = ctx
        self._sessions: dict[str, AgentSession] = {}
        self._tasks: set[asyncio.Task] = set()

    def start(self) -> None:
        room = self.ctx.room
        room.on("participant_connected", self.on_participant_connected)
        room.on("participant_disconnected", self.on_participant_disconnected)
        room.on("track_published", self.on_track_published)

    async def aclose(self) -> None:
        await utils.aio.cancel_and_wait(*self._tasks)
        await asyncio.gather(
            *[self._close_session(session) for session in self._sessions.values()]
        )
        room = self.ctx.room
        room.off("participant_connected", self.on_participant_connected)
        room.off("participant_disconnected", self.on_participant_disconnected)
        room.off("track_published", self.on_track_published)

    def maybe_start(self, participant: rtc.RemoteParticipant) -> None:
        if participant.identity in self._sessions:
            return
        if not should_transcribe(participant):
            logger.debug(
                "skip captions for %s (listener / no publish)",
                participant.identity,
            )
            return
        logger.info("starting captions STT for %s", participant.identity)
        task = asyncio.create_task(self._start_session(participant))
        self._tasks.add(task)

        def on_task_done(done: asyncio.Task) -> None:
            try:
                self._sessions[participant.identity] = done.result()
            except Exception:
                logger.exception(
                    "failed to start captions session for %s",
                    participant.identity,
                )
            finally:
                self._tasks.discard(done)

        task.add_done_callback(on_task_done)

    def on_participant_connected(self, participant: rtc.RemoteParticipant) -> None:
        self.maybe_start(participant)

    def on_participant_disconnected(
        self, participant: rtc.RemoteParticipant
    ) -> None:
        session = self._sessions.pop(participant.identity, None)
        if session is None:
            return
        logger.info("closing captions session for %s", participant.identity)
        task = asyncio.create_task(self._close_session(session))
        self._tasks.add(task)
        task.add_done_callback(lambda _: self._tasks.discard(task))

    def on_track_published(
        self,
        publication: rtc.RemoteTrackPublication,
        participant: rtc.RemoteParticipant,
    ) -> None:
        if publication.kind == rtc.TrackKind.KIND_AUDIO:
            self.maybe_start(participant)

    async def _start_session(
        self, participant: rtc.RemoteParticipant
    ) -> AgentSession:
        if participant.identity in self._sessions:
            return self._sessions[participant.identity]

        session = AgentSession()
        await session.start(
            agent=CaptionsTranscriber(participant_identity=participant.identity),
            room=self.ctx.room,
            room_options=room_io.RoomOptions(
                audio_input=True,
                text_output=True,
                audio_output=False,
                participant_identity=participant.identity,
                # Multi-participant rooms: register text input yourself if needed.
                text_input=False,
            ),
        )
        return session

    async def _close_session(self, sess: AgentSession) -> None:
        await sess.drain()
        await sess.aclose()


server = AgentServer()


@server.rtc_session(agent_name=AGENT_NAME)
async def entrypoint(ctx: JobContext) -> None:
    ctx.log_context_fields = {
        "room": ctx.room.name,
        "agent": AGENT_NAME,
        "stt_model": STT_MODEL,
        "stt_language": STT_LANGUAGE,
    }
    logger.info(
        "captions agent joining room=%s model=%s lang=%s",
        ctx.room.name,
        STT_MODEL,
        STT_LANGUAGE,
    )

    captions = MultiSpeakerCaptions(ctx)
    captions.start()

    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)
    for participant in ctx.room.remote_participants.values():
        captions.maybe_start(participant)

    async def cleanup() -> None:
        await captions.aclose()

    ctx.add_shutdown_callback(cleanup)


if __name__ == "__main__":
    cli.run_app(server)
