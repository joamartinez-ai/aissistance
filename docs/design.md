# Design overview

aissistance is a personal assistant **record**. Agents execute; the app records, shows and
reminds. This file summarises the design decisions that shape the code. The full design
document and backlog were written before the repo existed; this is the living version.

## Principles

- **Agent executes, app records.** No LLM inside the app; agents use the REST API.
- **Traceable.** Every write records its actor (user or agent token), time and reason.
- **Recurrence first.** Topics know when they were last done and when they are due next.
- **Adaptable, not free-form.** Agents fill typed blocks from a fixed catalog; the app renders them.
- **Privacy first.** No passwords or secrets are stored. Postgres RLS isolates every user.

## Decisions

| Topic | Decision |
| --- | --- |
| Language | TypeScript end to end |
| Hosting | Vercel (app) + Supabase (Postgres), free tiers |
| Login | Email one-time 6-digit code, implemented in the app (see below) |
| Agent integration | REST API under `/api/v1` with an OpenAPI spec; MCP server later |
| Agent autonomy | Per token: `direct` (writes apply) or `propose` (writes wait for approval) |
| Reminders | Email, Telegram, calendar feed (`.ics`); web push later |
| Areas | Health, Paperwork, Finance, Home, Vehicles, Pets |
| UI language | Spanish first, strings in `apps/web/src/i18n` |
| Repo and docs | English |
| License | AGPL-3.0 |
| Mobile | Installable PWA |

### Why login codes are implemented in the app, not with Supabase Auth

The design first proposed Supabase Auth. The MVP implements the same user-facing flow
(email, 6-digit code, no passwords) in about 150 lines (`apps/web/src/server/auth`):

- It works with any Postgres, so self-hosters and contributors do not need a Supabase project.
- Tests cover it end to end against a plain local database.
- Codes are HMAC-hashed, expire in 10 minutes, allow 5 attempts, and are rate limited.

Switching to Supabase Auth later only touches `server/auth`.

## Data isolation (RLS)

The app connects as the table owner. Every request made for a user runs in a transaction that
switches to the `app_user` role and sets `app.user_id`; every table has a policy
`user_id = app.current_user_id()`. See `apps/web/db/migrations/0001_init.sql` and
`apps/web/src/server/db/client.ts` (`withUser`).

## Repository layout

| Path | What |
| --- | --- |
| `apps/web` | Next.js app: UI, REST API, migrations |
| `packages/core` | Domain logic: schemas, recurrence, block catalog, playbook parsing |
| `packages/playbooks` | Built-in playbooks |
| `docs/` | This overview, deploy guide, agent guide |
