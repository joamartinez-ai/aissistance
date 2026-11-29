# Deploy on Vercel + Supabase

Everything below fits the free tiers for personal use.

## 1. Database (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. In **Project Settings → Database → Connection string**, copy the **Transaction pooler**
   URI (port 6543) and put your database password in it. This is `DATABASE_URL`.
3. From your machine, apply the migrations:

   ```bash
   DATABASE_URL="postgres://...:6543/postgres" pnpm db:migrate
   ```

   Run it again after each release that adds a file under `apps/web/db/migrations`.

## 2. Email (Resend)

1. Create an account at [resend.com](https://resend.com) and an API key (`RESEND_API_KEY`).
2. To send from your own address, verify a domain and set `EMAIL_FROM`, for example
   `aissistance <hola@tudominio.com>`. Without a domain, Resend only delivers to the
   address that owns the account, which is enough for personal use.

## 3. App (Vercel)

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and pnpm.
3. Add the environment variables:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | Supabase transaction pooler URI |
   | `SESSION_SECRET` | 32+ random characters (`openssl rand -base64 48`) |
   | `APP_URL` | Your Vercel URL, for example `https://aissistance.vercel.app` |
   | `RESEND_API_KEY` | From step 2 |
   | `EMAIL_FROM` | Sender address |

4. Deploy. Pull requests get preview deployments automatically.

## 4. Scheduled jobs

Reminders need `/api/cron/dispatch` called every few minutes. Instructions arrive with the
reminders milestone (M5).
