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
packages/shared       Shared TypeScript types
packages/livekit      LiveKit adapter (mock | Cloud token + RoomService)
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
| `SUPABASE_URL` | For real calendar | Supabase project URL |
| `SUPABASE_ANON_KEY` | For real calendar | Anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | For core-host create/approve | Server only |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Browser mirror of `SUPABASE_URL` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Browser mirror of `SUPABASE_ANON_KEY` |

There is no app-owned public base URL env today (no `NEXT_PUBLIC_APP_URL` / `SITE_URL`). After first deploy, add the Vercel URL to Supabase Auth redirect allow-list if you use magic-link.

Unset LiveKit / Supabase keys → app still builds and serves in **mock** mode (UI soft launch without secrets).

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

Create a project at [cloud.livekit.io](https://cloud.livekit.io), copy **URL / API Key / API Secret** into `apps/web/.env.local`, restart `pnpm dev`.

**Same Cloud project required.** `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` must all come from one LiveKit Cloud project’s **Settings → Keys**. `NEXT_PUBLIC_LIVEKIT_URL` must use that same project host. Mixing URL from project A with keys from project B yields `invalid token` / 401 on join even though the header pill previously showed `LK:livekit`.

On Vercel: set all four under **Project → Settings → Environment Variables** for Production (and Preview if used). After changing **any** LiveKit env var (including server-only key/secret), **redeploy** so serverless functions pick up the new values. Paste the secret **without** wrapping quotes — a value like `"abc…"` (quotes included) signs JWTs Cloud will reject as `invalid token`. Do not invent values; paste only from the LiveKit dashboard. Never commit secrets.

When these are **unset**, the app stays in **mock** mode (UI works; no WebRTC). Partial env (e.g. public URL alone) or a failed credentials probe shows **`LK:misconfig`** — not “livekit”.

`GET /api/livekit/status` probes join credentials via LiveKit Cloud `/rtc/validate` (same check as client join). `credentialsOk:false` with `credentialsCode:"secret_mismatch"` means the API key exists on the project URL but the **secret does not match** that key — re-copy key+secret as a pair from the dashboard, fix paste/quotes, redeploy. Safe fields `apiKeyLen` / `apiSecretLen` / `apiSecretHadWrappingQuotes` help confirm paste length without exposing secrets.

### Supabase (session calendar)

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Anon / publishable key (read, propose, remind, magic-link) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only — core-host create + approve |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional browser mirror of `SUPABASE_URL` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional browser mirror of `SUPABASE_ANON_KEY` |

Apply SQL under `packages/supabase/migrations/` (schema + optional core-host seed). When keys are **unset**, discovery falls back to the mock seed.

API surface:

- `GET /api/supabase/status` — `{ mode, configured, adminConfigured }` (no secrets)
- `GET /api/sessions` — discovery calendar (upcoming + pending_review)
- `POST /api/sessions` — **core-host create** → `live` / `upcoming`
- `POST /api/sessions/propose` — community propose → `pending_review`
- `POST /api/sessions/:id/approve` — core-host approve → `upcoming` / `live`
- `POST|DELETE /api/reminders` — Remind Me
- `POST /api/auth/magic-link` — host magic-link (Auth OTP; mock when unset)

Header pills show `LK:mock|livekit|misconfig` and `SB:mock|supabase`. Live room stage chrome shows connection state.

## LiveKit smoke test

With keys set in `apps/web/.env.local`:

1. `pnpm dev` → open the app
2. Join any Live Now room as a listener (display name + consent)
3. Confirm stage badge flips to **LiveKit • Connected** (and toast “Connected to LiveKit room”)
4. Optional: open the same room in a second browser/profile — remote audio attaches when someone publishes
5. Raise hand → **Demo: Host Controls** → Approve Mic → RoomService grants `canPublish`; enable mic
6. Captions remain **client-side ephemeral mock** (no recording / no archive)

API surface:

- `POST /api/livekit/token` — mint join JWT (listeners subscribe-only; speakers can publish); `503` with `LIVEKIT_MISCONFIG` when env is incomplete or URL hosts disagree
- `POST /api/livekit/grant-publish` — host grants/revokes publish via RoomService
- `GET /api/livekit/status` — `{ mode, configured, missing, serverUrlHost, publicUrlHost, urlHostsMatch, apiKeyPrefix, apiKeyLen, apiSecretLen, apiSecretHadWrappingQuotes, credentialsOk, credentialsCode, credentialsReason, credentialsHttpStatus, roomServiceOk }` (no secrets; probes `/rtc/validate` + RoomService when configured)

## Product flows (Studio)

1. **Discovery** — Live Now grid + 24/7 upcoming schedule (timezone CST ↔ UTC)
2. **Join gate** — display name + regional/community consent
3. **Live room** — stage, audience, ephemeral STT commentary (no permanent archive)
4. **Request to speak** — step-up email/pitch → host queue
5. **Host approve** — Demo: Host Controls pill (approve / decline / force mute) + LiveKit publish grant
6. **Propose session** — community proposals enter as `pending_review` (core hosts create/approve via API)
7. **Remind Me** — toggle reminder (Supabase `remind_me` when configured; mock otherwise)

## Visual system

Dark Broadcast Studio only as the default product UI:

- Background `#0B0D11` / surface `#141820` / border `#232936`
- Accent orange LIVE / CTAs
- Inter + JetBrains Mono

Editorial Salon and Command Console skins from the HTML ideation mock are **not** shipped as product defaults.
