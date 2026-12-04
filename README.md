# Audlyo

Live, account-light intellectual audio rooms. Listeners join with a display name; speakers/hosts step up for host approval. Product UI is **Direction 01 — Dark Broadcast Studio** (Midnight Terminal).

## Stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces (`apps/*`, `packages/*`) |
| Language | TypeScript |
| Web | Next.js 15 (App Router) — `apps/web` |
| Live audio | LiveKit Cloud (mocked until keys are set) |
| Data / light auth | Supabase (mocked until keys are set) |
| App host | Vercel |
| Edge / geo | Cloudflare (later) |

Shared packages:

- `@audlyo/shared` — domain types
- `@audlyo/livekit` — token mint, RoomService publish grants, mock fallback
- `@audlyo/supabase` — sessions calendar / Remind Me / magic-link + mock fallback

## Repo layout

```
apps/web              Next.js Dark Broadcast Studio UI
apps/captions-agent   LiveKit Agents worker (Inference STT → room captions)
packages/shared       Shared TypeScript types
packages/livekit      LiveKit adapter (mock | Cloud token + RoomService + captions dispatch)
packages/supabase     Supabase adapter + SQL migrations (mock | Cloud)
```

## How to run

Requirements: Node 20+, pnpm 10+.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Other scripts:

```bash
pnpm build       # build all packages + web
pnpm lint        # lint web
pnpm typecheck   # tsc across workspace
```

## Deploy on Vercel (soft launch)

Public repo: [pcloudata/audlyo](https://github.com/pcloudata/audlyo). Soft launch from **`main`**.

### Project settings (GitHub import)

In [Vercel](https://vercel.com/new) → Import `pcloudata/audlyo`:

| Setting | Value |
|---|---|
| Framework Preset | Next.js |
| Root Directory | `apps/web` |
| Install Command | leave default (Vercel detects `packageManager: pnpm@10.33.4` and installs from the monorepo root) |
| Build Command | leave default (`next build` from `apps/web`) |
| Output Directory | leave default (Next.js) |
| Node.js Version | **20.x** (Project Settings → General) |

Keep **Include source files outside of the Root Directory in the Build Step** enabled so `@audlyo/*` workspace packages resolve.

No `vercel.json` is required for this layout. Override install/build only if the dashboard mis-detects pnpm.

### Environment variables

Set these under **Project Settings → Environment Variables** for **Production** and **Preview** (values from LiveKit / Supabase dashboards — never commit `.env*`).

| Name | Required for soft launch? | Notes |
|---|---|---|
| `LIVEKIT_URL` | For real audio | Server LiveKit project URL (`wss://…`) |
| `LIVEKIT_API_KEY` | For real audio | Server only |
| `LIVEKIT_API_SECRET` | For real audio | Server only |
| `NEXT_PUBLIC_LIVEKIT_URL` | For real audio | Same WebSocket URL for the browser |
| `LIVEKIT_CAPTIONS_ENABLED` | For live captions | `true` after deploying `apps/captions-agent`; unset keeps demo/idle |
| `LIVEKIT_CAPTIONS_AGENT_NAME` | For live captions | Default `audlyo-captions` (must match agent dispatch name) |
| `SUPABASE_URL` | For real calendar / Auth | Supabase project URL |
| `SUPABASE_ANON_KEY` | For real calendar / Auth | Anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | For core-host create/approve | Server only |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Browser mirror of `SUPABASE_URL` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Browser mirror of `SUPABASE_ANON_KEY` |
| `RESEND_API_KEY` | For Remind Me email | Resend API key (server only) |
| `REMIND_FROM_EMAIL` | For Remind Me email | Verified from address (e.g. `Audlyo <reminders@yourdomain.com>`) |
| `NEXT_PUBLIC_APP_URL` | For magic-link + Remind Me links | Canonical origin, e.g. `https://audlyo.vercel.app` (no trailing slash) |
| `SITE_URL` | Optional alias | Server fallback if `NEXT_PUBLIC_APP_URL` is unset |

Unset LiveKit / Supabase keys → app still builds and serves in **mock** mode (UI soft launch without secrets). Mock magic-link signs in a host cookie immediately (no email).

### Supabase Auth redirect allow-list (magic-link hosts)

Product lock: **email magic-link only** (no Google / GitHub).

In [Supabase Dashboard](https://supabase.com/dashboard) → **Authentication → URL Configuration**:

| Setting | Value |
|---|---|
| Site URL | `https://audlyo.vercel.app` (or your custom domain) |
| Redirect URLs | `https://audlyo.vercel.app/auth/callback` |
| Redirect URLs (local) | `http://localhost:3000/auth/callback` |

Also set `NEXT_PUBLIC_APP_URL` (and optionally `SITE_URL`) on Vercel to the same Site URL origin so `signInWithOtp` uses `emailRedirectTo=…/auth/callback`.

Host powers require a row in `public.hosts` with role `host` or `core_host` (see seed migration). Auth alone without a hosts row does not unlock create / approve / Host Controls.

### Trigger deploy

1. Link the GitHub repo and confirm Root Directory `apps/web`.
2. (Optional) paste env vars in the dashboard, then **Deploy**.
3. Or deploy first with no secrets (mock), then add vars → **Redeploy** the latest Production deployment.

Production URL will be `https://<project>.vercel.app` (or your custom domain later).

## Environment variables

Copy `.env.example` to `apps/web/.env.local`. **Do not invent or commit secrets.**

### LiveKit Cloud (required for real audio)

| Variable | Where | Purpose |
|---|---|---|
| `LIVEKIT_URL` | Server | Project URL from LiveKit Cloud (e.g. `wss://your-project.livekit.cloud`) |
| `LIVEKIT_API_KEY` | Server only | API key for token mint + RoomService |
| `LIVEKIT_API_SECRET` | Server only | API secret (never expose to the browser) |
| `NEXT_PUBLIC_LIVEKIT_URL` | Browser / build | Same project WebSocket URL (must match `LIVEKIT_URL` host) |
| `LIVEKIT_CAPTIONS_ENABLED` | Server | `true` to dispatch live captions agent; unset = demo/idle fallback |
| `LIVEKIT_CAPTIONS_AGENT_NAME` | Server | Explicit agent name (default `audlyo-captions`) |
| `LIVEKIT_CAPTIONS_STT_MODEL` | Server (docs) | Default `deepgram/nova-3` (agent owns runtime STT) |
| `LIVEKIT_CAPTIONS_STT_LANGUAGE` | Server (docs) | Default `en` (monolingual) |

Create a project at [cloud.livekit.io](https://cloud.livekit.io), copy **URL / API Key / API Secret** into `apps/web/.env.local`, restart `pnpm dev`.

**Same Cloud project required.** `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` must all come from one LiveKit Cloud project’s **Settings → Keys**. `NEXT_PUBLIC_LIVEKIT_URL` must use that same project host. Mixing URL from project A with keys from project B yields `invalid token` / 401 on join even though the header pill previously showed `LK:livekit`.

On Vercel: set all four under **Project → Settings → Environment Variables** for Production (and Preview if used). After changing **any** LiveKit env var (including server-only key/secret), **redeploy** so serverless functions pick up the new values. Paste the secret **without** wrapping quotes — a value like `"abc…"` (quotes included) signs JWTs Cloud will reject as `invalid token`. Do not invent values; paste only from the LiveKit dashboard. Never commit secrets.

When these are **unset**, the app stays in **mock** mode (UI works; no WebRTC). Partial env (e.g. public URL alone) or a failed credentials probe shows **`LK:misconfig`** — not “livekit”.

`GET /api/livekit/status` probes join credentials via LiveKit Cloud `/rtc/validate` (same check as client join). `credentialsOk:false` with `credentialsCode:"secret_mismatch"` means the API key exists on the project URL but the **secret does not match** that key — re-copy key+secret as a pair from the dashboard, fix paste/quotes, redeploy. Safe fields `apiKeyLen` / `apiSecretLen` / `apiSecretHadWrappingQuotes` help confirm paste length without exposing secrets.

### Supabase (session calendar + host magic-link)

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Anon / publishable key (read, propose, remind, magic-link) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only — core-host create + approve against Postgres |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional browser mirror of `SUPABASE_URL` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional browser mirror of `SUPABASE_ANON_KEY` |
| `NEXT_PUBLIC_APP_URL` | Canonical app origin for Auth `emailRedirectTo` + Remind Me links |
| `SITE_URL` | Optional server alias for the same origin |

Apply SQL under `packages/supabase/migrations/` in order (schema, optional core-host seed, Remind Me upsert UPDATE policy). When keys are **unset**, discovery falls back to the mock seed and magic-link uses an honest mock host session.

### Remind Me email (Resend transactional)

Product lock: Remind Me is email via Supabase Auth / transactional mail. **Persistence** uses Supabase `remind_me` (or in-memory mock when Supabase is unset). **Delivery** for v1 is a **confirmation email on set** via [Resend](https://resend.com) (same provider can also be wired as Supabase Auth custom SMTP for magic-link — sibling path).

| Variable | Purpose |
|---|---|
| `RESEND_API_KEY` | Server-only Resend API key |
| `REMIND_FROM_EMAIL` | Verified sender (`Name <email@domain>`) |
| `NEXT_PUBLIC_APP_URL` | Link target in the confirmation body + Auth redirects (defaults to soft-launch host in copy) |

Setup:

1. Create a Resend account → API key → verify a sending domain (or use Resend’s onboarding sender while testing).
2. Set `RESEND_API_KEY` + `REMIND_FROM_EMAIL` in `apps/web/.env.local` and on Vercel (Production + Preview). **Redeploy** after changing server env.
3. Set `NEXT_PUBLIC_APP_URL` to `https://audlyo.vercel.app` (or custom domain) for Auth redirects and email links.
4. Smoke: `GET /api/reminders/status` → `mailConfigured:true` / `mailMode:"resend"` when both keys are set; otherwise `mailMode:"unset"` (reminders still save; no pretend send).

Pre-session cron reminders are deferred (confirmation-first). No secrets are invented or committed.

API surface:

- `GET /api/supabase/status` — `{ mode, configured, adminConfigured }` (no secrets)
- `GET /api/sessions` — discovery calendar (upcoming + pending_review for hosts); Studio hides `pending_review` from the public schedule; pass `?email=` for per-listener Reminded flags
- `POST /api/sessions` — **core-host create** → `live` / `upcoming` (**requires host magic-link session**)
- `POST /api/sessions/propose` — community propose → `pending_review` (account-light)
- `POST /api/sessions/:id/approve` — host approve → `upcoming` / `live` (**requires host magic-link session**)
- `POST|DELETE /api/reminders` — Remind Me (POST sends confirmation when Resend is configured)
- `GET /api/reminders/status` — `{ mode, configured, mailMode, mailConfigured }` (no secrets)
- `POST /api/auth/magic-link` — email OTP; `{ mock: true, sessionEstablished: true }` when unset
- `GET /auth/callback` — Auth redirect (code / token_hash → httpOnly cookies)
- `GET /api/auth/session` — current host session (no secrets)
- `POST /api/auth/sign-out` — clear host cookies

Header pills show `LK:mock|livekit|misconfig` and `SB:mock|supabase`. Live room stage chrome shows connection state. Host Controls and core-host create appear only after magic-link host sign-in.

## LiveKit smoke test

With keys set in `apps/web/.env.local`:

1. `pnpm dev` → open the app
2. Join any Live Now room as a listener (display name + consent)
3. Confirm stage badge flips to **LiveKit • Connected** (and toast “Connected to LiveKit room”)
4. Optional: open the same room in a second browser/profile — remote audio attaches when someone publishes
5. Host sign-in (magic-link) → **Host Controls** → Approve Mic → RoomService grants `canPublish`; enable mic
6. Captions: **demo/idle** until `LIVEKIT_CAPTIONS_ENABLED=true` + captions agent is running; then **Live captions** via Inference (no archive)

API surface:

- `POST /api/livekit/token` — mint join JWT (listeners subscribe-only; speakers can publish); dispatches captions agent when enabled; `503` with `LIVEKIT_MISCONFIG` when env is incomplete or URL hosts disagree
- `POST /api/livekit/grant-publish` — host grants/revokes publish via RoomService
- `GET /api/livekit/status` — `{ mode, configured, missing, …, captions: { mode, enabled, agentName, sttModel, sttLanguage, reason, ephemeral, archive } }` (no secrets; probes `/rtc/validate` + RoomService when configured)

### Live captions (LiveKit Inference + Deepgram Nova-3)

Product lock: ephemeral live captions only — **no permanent transcript archive**. STT runs through **LiveKit Inference** (`deepgram/nova-3`, monolingual `en`). **No separate Deepgram API key.**

1. Deploy the worker in `apps/captions-agent` to LiveKit Cloud (`lk agent create`) or run it locally (`python agent.py dev`). Dispatch name: `audlyo-captions`.
2. Confirm Inference is available on your LiveKit Cloud plan (Ship+).
3. Set on Vercel / `.env.local`:
   - `LIVEKIT_CAPTIONS_ENABLED=true`
   - `LIVEKIT_CAPTIONS_AGENT_NAME=audlyo-captions` (optional if using the default)
4. Redeploy the Next app. Join a room → token API dispatches the agent; Studio badge becomes **Live captions**.
5. When `LIVEKIT_CAPTIONS_ENABLED` is unset: Studio keeps the honest **Demo captions** / idle fallback (no pretend STT).

See `apps/captions-agent/README.md` for agent-local env and Cloud deploy steps.

## Product flows (Studio)

1. **Discovery** — Live Now grid + 24/7 upcoming schedule (timezone CST ↔ UTC)
2. **Join gate** — display name + explicit regional/community consent (unchecked by default)
3. **Live room** — stage, LiveKit audience roster when connected, ephemeral live captions when Inference agent is configured (otherwise honest demo/idle; no permanent archive)

4. **Request to speak** — step-up email/pitch → host queue
5. **Host approve** — magic-link host → Host Controls pill (approve / decline / force mute) + LiveKit publish grant
6. **Propose session** — community proposals enter as `pending_review` (host review queue only); signed-in hosts create/approve for the public calendar
7. **Remind Me** — email prompt (stored on-device) → persist `remind_me` + confirmation email when Resend is set; durable Reminded toggle (idempotent clear)
8. **Host magic-link** — email OTP only; listeners stay display-name only

## Visual system

Dark Broadcast Studio only as the default product UI:

- Background `#0B0D11` / surface `#141820` / border `#232936`
- Accent orange LIVE / CTAs
- Inter + JetBrains Mono

Editorial Salon and Command Console skins from the HTML ideation mock are **not** shipped as product defaults.
