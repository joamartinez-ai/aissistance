# aissistance

An open source personal assistant **record**. Your AI agent of choice (Claude, ChatGPT,
a script) does the work; aissistance keeps track of it: dashboards per area of your life,
timelines of what happened, what is due next, and reminders.

- No AI inside: agents talk to it through a REST API.
- Traceable: every change records who made it (you or which agent) and why.
- Recurrence first: medical check-ups, renewals, vaccinations, taxes.
- Privacy first: never stores passwords; each user's data is isolated with Postgres RLS.

> Status: early MVP under construction. See the milestones in GitHub.

## Stack

Next.js (App Router) + TypeScript, Postgres (Supabase in production), Drizzle ORM,
Tailwind CSS. Deployed on Vercel.

## Repository layout

| Path | What |
| --- | --- |
| `apps/web` | Next.js app: UI, REST API, migrations |
| `packages/core` | Domain logic shared by the app and future tools |
| `packages/playbooks` | Predefined skills agents can follow |
| `docs/` | Design document, backlog, deploy guide |

## Getting started

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup and [docs/deploy.md](docs/deploy.md)
to run your own instance on Vercel + Supabase.

## License

[AGPL-3.0](LICENSE). If you run a modified version as a service, you must publish your changes.
