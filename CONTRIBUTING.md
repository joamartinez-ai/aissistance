# Contributing

Thanks for helping. aissistance is AGPL-3.0: anyone who runs a modified version as a
service must publish their changes.

## Setup

Requirements: Node 22, pnpm 10, Postgres 16 (local install or Docker).

```bash
pnpm install
cp apps/web/.env.example apps/web/.env   # edit DATABASE_URL and SESSION_SECRET
pnpm db:migrate
pnpm dev                                  # http://localhost:3000
```

Without `RESEND_API_KEY`, login codes are printed in the terminal running `pnpm dev`.

Postgres with Docker:

```bash
docker run -d --name aiss-pg -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=aissistance -p 5432:5432 postgres:16
```

## Workflow

- One PR per story; branch `<issue-id>-short-name`; the PR closes its issue.
- `pnpm lint`, `pnpm typecheck` and `pnpm test` must pass (CI runs them).
- New tables need RLS policies and a test that proves isolation between users.
- UI text goes in `apps/web/src/i18n/es.ts`; code, comments and docs are in English.

## Code of conduct

We follow the [Contributor Covenant 2.1](https://www.contributor-covenant.org/version/2/1/code_of_conduct/).
Be kind; report problems to the maintainers through a private GitHub contact.
