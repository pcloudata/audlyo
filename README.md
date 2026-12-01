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
- `@audlyo/livekit` — LiveKit client interface + mock
- `@audlyo/supabase` — sessions / Remind Me / magic-link stubs + mock

## Repo layout

```
apps/web              Next.js Dark Broadcast Studio UI
packages/shared       Shared TypeScript types
packages/livekit      LiveKit adapter (mock | cloud stub)
packages/supabase     Supabase adapter (mock | cloud stub)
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

## Environment variables

Copy `.env.example` to `apps/web/.env.local`. **Do not invent or commit secrets.**

| Variable | Purpose |
|---|---|
| `LIVEKIT_URL` | LiveKit Cloud WebSocket / server URL |
| `LIVEKIT_API_KEY` | LiveKit API key (server) |
| `LIVEKIT_API_SECRET` | LiveKit API secret (server) |
| `NEXT_PUBLIC_LIVEKIT_URL` | Public LiveKit URL for the browser client |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase key (token minting / mail later) |

When LiveKit or Supabase keys are unset, the app uses **mock clients** so discovery, join gate, live room, ephemeral captions, propose session (`pending_review`), host approve, and Remind Me all work locally.

Header pills show `LK:mock|livekit` and `SB:mock|supabase` so you can see which mode is active.

## Product flows (Studio)

1. **Discovery** — Live Now grid + 24/7 upcoming schedule (timezone CST ↔ UTC)
2. **Join gate** — display name + regional/community consent
3. **Live room** — stage, audience, ephemeral STT commentary (no permanent archive)
4. **Request to speak** — step-up email/pitch → host queue
5. **Host approve** — Demo: Host Controls pill (approve / decline / force mute)
6. **Propose session** — community proposals enter as `pending_review`
7. **Remind Me** — toggle reminder (mock email via Supabase interface)

## Visual system

Dark Broadcast Studio only as the default product UI:

- Background `#0B0D11` / surface `#141820` / border `#232936`
- Accent orange LIVE / CTAs
- Inter + JetBrains Mono

Editorial Salon and Command Console skins from the HTML ideation mock are **not** shipped as product defaults.
