# aissistance

An open source personal assistant **record**. Your AI agent of choice (Claude, ChatGPT,
a script) does the work; aissistance keeps track of it: dashboards per area of your life,
timelines of what happened, what is due next, and reminders.

- No AI inside: agents talk to it through a REST API.
- Traceable: every change records who made it (you or which agent) and why.
- Recurrence first: medical check-ups, renewals, vaccinations, taxes.
- Privacy first: never stores passwords; each user's data is isolated with Postgres RLS.

> Status: MVP. See the milestones in GitHub.

## What it does

- **Areas and topics**: Health, Paperwork, Finance, Home, Vehicles and Pets, each with topics
  that have tasks, a timeline, contacts, documents and accounts (never passwords).
- **Recurrence and reminders**: cycles such as "every 6 months", reminders by email or
  Telegram, and a private calendar feed.
- **Adaptive blocks**: agents fill typed blocks (ranked provider options, booking buttons,
  appointments, requirements) and the app renders them safely.
- **Playbooks**: instructions agents follow for common topics (specialist appointments,
  government procedures, monthly finance summaries...), and the app shows what is missing.
- **Agent API**: scoped tokens, optional approval of every change, idempotent writes and an
  OpenAPI spec. Start with [docs/agents.md](docs/agents.md).

## Stack

Next.js (App Router) + TypeScript, Postgres (Supabase in production), Drizzle ORM,
Tailwind CSS. Deployed on Vercel.

## Repository layout

| Path | What |
| --- | --- |
| `apps/web` | Next.js app: UI, REST API, migrations |
| `packages/core` | Domain logic shared by the app and future tools |
| `packages/playbooks` | Predefined skills agents can follow |
| `docs/` | Design notes, agent quickstart, deploy guide |

## Getting started

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup and [docs/deploy.md](docs/deploy.md)
to run your own instance on Vercel + Supabase.

## License

[AGPL-3.0](LICENSE). If you run a modified version as a service, you must publish your changes.
