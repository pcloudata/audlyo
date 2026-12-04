# Audlyo captions agent

LiveKit Agents worker that transcribes **speaker / publish tracks** with
**LiveKit Inference + Deepgram Nova-3 (monolingual EN)** and fans partial +
final captions to room listeners on the `lk.transcription` text stream.

Ephemeral only — no DB / file archive.

## Prerequisites

1. LiveKit Cloud project with **Inference** available on your plan (Ship+).
2. Same `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` as `apps/web`.
3. No separate Deepgram API key for the Inference path.

## Local run

```bash
cd apps/captions-agent
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env.local   # paste real LiveKit keys
# load dotenv picks up .env; symlink or export as needed
python agent.py dev
```

Dispatch name defaults to `audlyo-captions`.

## Deploy to LiveKit Cloud

From this directory (with [LiveKit CLI](https://docs.livekit.io/home/cli/) authenticated):

```bash
lk cloud auth
lk agent create
```

Confirm the agent registers as `audlyo-captions` (see `agent_name` in `agent.py`).
Set secrets in Cloud if needed (`lk agent update-secrets`); LiveKit project
credentials are usually injected automatically for Cloud Agents.

## Wire the web app

In `apps/web/.env.local` (and Vercel):

```
LIVEKIT_CAPTIONS_ENABLED=true
LIVEKIT_CAPTIONS_AGENT_NAME=audlyo-captions
```

Redeploy the Next app. On room join, the token API dispatches this agent.
Studio shows **Live captions** when configured; otherwise keeps the honest
demo / idle fallback.
