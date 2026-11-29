import { type IcsEvent, icsCalendar } from "@/lib/ics";
import { systemDb, withUser } from "@/server/db/client";
import { blocks, tasks, topics, users } from "@/server/db/schema";
import { env } from "@/server/env";
import { hashToken } from "@/server/repo/tokens";
import { blockDataSchemas } from "@aissistance/core";
import { and, eq, isNotNull, notInArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Private calendar feed: /api/calendar/<secret>.ics. Anyone with the address can read it, so
 * it is only shown once and can be rotated from Ajustes.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const secret = file.replace(/\.ics$/, "");
  if (!/^cal_[A-Za-z0-9_-]{20,}$/.test(secret)) return new Response("Not found", { status: 404 });
  const [user] = await systemDb()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.calendarTokenHash, hashToken(secret)));
  if (!user) return new Response("Not found", { status: 404 });

  const app = env().APP_URL;
  const events = await withUser(user.id, async (tx) => {
    const out: IcsEvent[] = [];
    const topicRows = await tx
      .select({ id: topics.id, title: topics.title, due: topics.nextDueAt })
      .from(topics)
      .where(and(eq(topics.status, "active"), isNotNull(topics.nextDueAt)));
    for (const t of topicRows) {
      if (!t.due) continue;
      out.push({
        uid: `topic-${t.id}@aissistance`,
        start: t.due,
        allDay: true,
        summary: t.title,
        url: `${app}/topics/${t.id}`,
      });
    }
    const taskRows = await tx
      .select({
        id: tasks.id,
        title: tasks.title,
        due: tasks.dueAt,
        topicId: tasks.topicId,
        topicTitle: topics.title,
      })
      .from(tasks)
      .innerJoin(topics, eq(topics.id, tasks.topicId))
      .where(and(isNotNull(tasks.dueAt), notInArray(tasks.status, ["done", "cancelled"])));
    for (const t of taskRows) {
      if (!t.due) continue;
      out.push({
        uid: `task-${t.id}@aissistance`,
        start: t.due,
        allDay: true,
        summary: `${t.title} (${t.topicTitle})`,
        url: `${app}/topics/${t.topicId}`,
      });
    }
    const appts = await tx
      .select({ id: blocks.id, topicId: blocks.topicId, data: blocks.data, title: topics.title })
      .from(blocks)
      .innerJoin(topics, eq(topics.id, blocks.topicId))
      .where(eq(blocks.type, "appointment"));
    for (const b of appts) {
      const a = blockDataSchemas.appointment.safeParse(b.data);
      if (!a.success || a.data.status === "cancelled") continue;
      out.push({
        uid: `block-${b.id}@aissistance`,
        start: a.data.starts_at,
        end: a.data.ends_at,
        summary: `${b.title}${a.data.provider ? ` · ${a.data.provider}` : ""}`,
        location: a.data.location,
        description: a.data.prep,
        url: `${app}/topics/${b.topicId}`,
      });
    }
    return out;
  });
  return new Response(icsCalendar(events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "private, max-age=900",
    },
  });
}
