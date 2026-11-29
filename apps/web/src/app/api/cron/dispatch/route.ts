import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { dispatch } from "@/server/notify/dispatch";

export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = env().CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Sends due reminders. Called by a scheduler (Supabase pg_cron, Vercel Cron or GitHub Actions)
 * with "Authorization: Bearer $CRON_SECRET". Safe to call as often as you like.
 */
async function handle(req: Request) {
  if (!env().CRON_SECRET) {
    return Response.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  }
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await dispatch());
}

export const GET = handle;
export const POST = handle;
