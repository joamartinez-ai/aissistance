# Deploy on Vercel + Supabase

Everything below fits the free tiers for personal use.

## 1. Database (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. Click **Connect** at the top of the dashboard and copy the **Transaction pooler** URI
   (port 6543), then put your database password in it. This is `DATABASE_URL`. Copy the
   host as shown: it is `aws-0-<region>` or `aws-1-<region>` depending on the project, and
   the wrong one fails with `tenant/user ... not found`.
3. From your machine, apply the migrations:

   ```bash
   DATABASE_URL="postgres://...:6543/postgres" pnpm db:migrate
   ```

   Run it again after each release that adds a file under `apps/web/db/migrations`.

   **Optional: a dedicated owner role.** The app expects to connect as the role that owns
   the tables (it switches to `app_user` inside each request, so row level security
   applies). Instead of `postgres` you can use a role of your own, which also lets you
   rotate its password without touching the rest of Supabase:

   ```sql
   create role aiss_owner login createrole password '<long random password>';
   grant aiss_owner to postgres with set true, inherit false;
   grant create on schema public to aiss_owner;
   ```

   Run the migrations as that role (`set role aiss_owner;` first if you paste them into the
   SQL editor), and use `aiss_owner.<project-ref>` as the user in `DATABASE_URL`.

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
   | `CRON_SECRET` | 16+ random characters; protects the reminder dispatcher |
   | `TELEGRAM_BOT_TOKEN` | Optional, see step 5 |
   | `TELEGRAM_BOT_USERNAME` | Optional, the bot's username without `@` |
   | `TELEGRAM_WEBHOOK_SECRET` | Optional, 16+ random characters |

4. In **Settings → Deployment Protection**, set Vercel Authentication to **Standard
   Protection**. It keeps preview deployments private but leaves the production domain
   public, which the login page, agents, Telegram and the cron job all need. With "All
   Deployments" every request outside your browser gets a Vercel login page.
5. Deploy. Pull requests get preview deployments automatically.

## 4. Scheduled jobs (reminders)

Reminders are sent by `GET /api/cron/dispatch` with the header
`Authorization: Bearer $CRON_SECRET`. Each call queues what is due and sends it; calling it
more often never sends a reminder twice, and failed sends are retried with backoff (5, 10, 20
and 40 minutes). Reminders go out at the user's notify hour (9:00 by default), so the
dispatcher should run at least every 15 minutes.

**Recommended: Supabase `pg_cron` + `pg_net` (free, every 10 minutes).** In the Supabase SQL
editor, enable both extensions (**Database → Extensions**) and run:

```sql
-- Keep the secret in Vault so it does not show up in cron.job.
select vault.create_secret('YOUR_CRON_SECRET', 'aissistance_cron_secret');

select cron.schedule(
  'aissistance-dispatch',
  '*/10 * * * *',
  $$
  select net.http_get(
    url := 'https://YOUR-APP.vercel.app/api/cron/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (
      select decrypted_secret from vault.decrypted_secrets
      where name = 'aissistance_cron_secret')),
    timeout_milliseconds := 30000
  );
  $$
);
```

Calls and their status codes are in `net._http_response` for a few hours.

**Fallback: Vercel Cron.** `apps/web/vercel.json` already schedules one call a day at 12:00
UTC (9:00 in Buenos Aires), which is all the Hobby plan allows. Vercel sends
`CRON_SECRET` automatically. With only this, reminders arrive once a day at that time.

To check it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-APP.vercel.app/api/cron/dispatch
# {"queued":0,"sent":0,"failed":0}
```

## 5. Telegram (optional)

1. Talk to [@BotFather](https://t.me/BotFather), run `/newbot`, and keep the token
   (`TELEGRAM_BOT_TOKEN`) and username (`TELEGRAM_BOT_USERNAME`).
2. Pick a random `TELEGRAM_WEBHOOK_SECRET` and register the webhook once:

   ```bash
   curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
     -d "url=https://YOUR-APP.vercel.app/api/telegram/webhook" \
     -d "secret_token=$TELEGRAM_WEBHOOK_SECRET"
   ```

3. In **Ajustes → Notificaciones**, press **Vincular Telegram** and send the code to the bot.
   `/stop` in the chat unlinks it.

## 6. Calendar feed

**Ajustes → Calendario** creates a private `.ics` address with due dates, dated tasks and
appointments. Subscribe to it from Google Calendar (**Other calendars → From URL**), Apple
Calendar or Outlook. Anyone with the address can read it, so generating a new one disables
the old one.
