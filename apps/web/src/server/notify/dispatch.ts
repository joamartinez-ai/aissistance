import {
  NOTIFY_CHANNELS,
  type NotifyChannel,
  isAutomatic,
  leadFireAt,
  localDay,
} from "@aissistance/core";
import { and, eq, gte, inArray, isNotNull, lte, notInArray, sql } from "drizzle-orm";
import { systemDb } from "../db/client";
import {
  type DeliveryPayload,
  areas,
  reminderDeliveries,
  reminders,
  tasks,
  topics,
  users,
} from "../db/schema";
import { sendEmail } from "../email/send";
import { renderReminderMessage } from "./message";
import { sendTelegram } from "./telegram";

const MAX_ATTEMPTS = 5;
const LEASE_MS = 10 * 60_000;
/** Fixed-time reminders older than this are dropped instead of sent late. */
const STALE_FIXED_MS = 3 * 86_400_000;
const DAY_MS = 86_400_000;

type User = typeof users.$inferSelect;
type Candidate = {
  userId: string;
  dedupeKey: string;
  targetType: "topic" | "task";
  targetId: string;
  topicId: string;
  dueAt: Date | null;
  fireAt: Date;
  channels: string[];
  payload: DeliveryPayload;
};

export type DispatchResult = { queued: number; sent: number; failed: number };

const usable = (u: User, channels: string[]): NotifyChannel[] =>
  channels.filter(
    (c): c is NotifyChannel =>
      (NOTIFY_CHANNELS as readonly string[]).includes(c) &&
      (c !== "telegram" || Boolean(u.telegramChatId)),
  );

/** Works out which reminders are due now. Pure apart from its inputs, so it is easy to test. */
export function dueCandidates(input: {
  now: Date;
  users: User[];
  targets: {
    type: "topic" | "task";
    id: string;
    userId: string;
    topicId: string;
    title: string;
    topicTitle: string;
    area: string;
    dueAt: Date;
    /** Automatic payments get no default reminders, only ones set on them explicitly. */
    automatic?: boolean;
  }[];
  reminders: (typeof reminders.$inferSelect)[];
  fixedTargets: Map<string, { title: string; topicTitle: string; topicId: string; area: string }>;
}): Candidate[] {
  const byUser = new Map(input.users.map((u) => [u.id, u]));
  const leadsFor = new Map<string, (typeof reminders.$inferSelect)[]>();
  for (const r of input.reminders) {
    if (r.leadDays === null) continue;
    const key = r.topicId ? `topic:${r.topicId}` : `task:${r.taskId}`;
    leadsFor.set(key, [...(leadsFor.get(key) ?? []), r]);
  }
  const out: Candidate[] = [];

  for (const t of input.targets) {
    const u = byUser.get(t.userId);
    if (!u) continue;
    const tz = u.timezone;
    const dueDay = localDay(t.dueAt, tz);
    if (dueDay < localDay(input.now, tz)) continue; // overdue items live on the dashboard
    const own = leadsFor.get(`${t.type}:${t.id}`);
    if (!own && t.automatic) continue;
    const leads = own
      ? own.map((r) => ({ lead: r.leadDays ?? 0, channels: r.channels, note: r.note }))
      : u.defaultLeadDays.map((lead) => ({ lead, channels: null, note: null }));
    // Of the reminders whose time has come, only the closest to the due date fires; earlier
    // ones that were missed (for example, a reminder added late) are superseded.
    const fired = leads
      .map((l) => ({ ...l, fireAt: leadFireAt(t.dueAt, l.lead, u.notifyHour, tz) }))
      .filter((l) => l.fireAt <= input.now)
      .sort((a, b) => a.lead - b.lead)[0];
    if (!fired) continue;
    out.push({
      userId: u.id,
      dedupeKey: `${t.type}:${t.id}:${dueDay}:${fired.lead}`,
      targetType: t.type,
      targetId: t.id,
      topicId: t.topicId,
      dueAt: t.dueAt,
      fireAt: fired.fireAt,
      channels: usable(u, fired.channels ?? u.notifyChannels),
      payload: {
        title: t.title,
        topic_title: t.topicTitle,
        area: t.area,
        due_at: t.dueAt.toISOString(),
        lead_days: fired.lead,
        note: fired.note,
      },
    });
  }

  for (const r of input.reminders) {
    if (!r.remindAt || r.remindAt > input.now) continue;
    if (input.now.getTime() - r.remindAt.getTime() > STALE_FIXED_MS) continue;
    const u = byUser.get(r.userId);
    const key = r.topicId ? `topic:${r.topicId}` : `task:${r.taskId}`;
    const target = input.fixedTargets.get(key);
    if (!u || !target) continue;
    out.push({
      userId: u.id,
      dedupeKey: `reminder:${r.id}`,
      targetType: r.topicId ? "topic" : "task",
      targetId: (r.topicId ?? r.taskId) as string,
      topicId: target.topicId,
      dueAt: null,
      fireAt: r.remindAt,
      channels: usable(u, r.channels ?? u.notifyChannels),
      payload: {
        title: target.title,
        topic_title: target.topicTitle,
        area: target.area,
        due_at: null,
        lead_days: null,
        note: r.note,
      },
    });
  }
  return out;
}

async function loadCandidates(now: Date): Promise<Candidate[]> {
  const db = systemDb();
  const allUsers = await db.select().from(users);
  const windowStart = new Date(now.getTime() - 2 * DAY_MS);
  const windowEnd = new Date(now.getTime() + 400 * DAY_MS);
  const topicRows = await db
    .select({
      id: topics.id,
      userId: topics.userId,
      title: topics.title,
      dueAt: topics.nextDueAt,
      area: areas.slug,
      attributes: topics.attributes,
      tags: topics.tags,
    })
    .from(topics)
    .innerJoin(areas, eq(areas.id, topics.areaId))
    .where(
      and(
        eq(topics.status, "active"),
        isNotNull(topics.nextDueAt),
        gte(topics.nextDueAt, windowStart),
        lte(topics.nextDueAt, windowEnd),
      ),
    );
  const taskRows = await db
    .select({
      id: tasks.id,
      userId: tasks.userId,
      topicId: tasks.topicId,
      title: tasks.title,
      dueAt: tasks.dueAt,
      topicTitle: topics.title,
      area: areas.slug,
      assignee: tasks.assignee,
    })
    .from(tasks)
    .innerJoin(topics, eq(topics.id, tasks.topicId))
    .innerJoin(areas, eq(areas.id, topics.areaId))
    .where(
      and(
        notInArray(tasks.status, ["done", "cancelled"]),
        isNotNull(tasks.dueAt),
        gte(tasks.dueAt, windowStart),
        lte(tasks.dueAt, windowEnd),
      ),
    );
  const allReminders = await db.select().from(reminders);

  // Fixed-time reminders need their target even when it has no due date.
  const fixed = allReminders.filter((r) => r.remindAt && r.remindAt <= now);
  const fixedTargets = new Map<
    string,
    { title: string; topicTitle: string; topicId: string; area: string }
  >();
  const fixedTopicIds = fixed.flatMap((r) => (r.topicId ? [r.topicId] : []));
  const fixedTaskIds = fixed.flatMap((r) => (r.taskId ? [r.taskId] : []));
  if (fixedTopicIds.length) {
    for (const t of await db
      .select({ id: topics.id, title: topics.title, area: areas.slug, status: topics.status })
      .from(topics)
      .innerJoin(areas, eq(areas.id, topics.areaId))
      .where(inArray(topics.id, fixedTopicIds))) {
      if (t.status === "archived" || t.status === "done") continue;
      fixedTargets.set(`topic:${t.id}`, {
        title: t.title,
        topicTitle: t.title,
        topicId: t.id,
        area: t.area,
      });
    }
  }
  if (fixedTaskIds.length) {
    for (const t of await db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        topicId: tasks.topicId,
        topicTitle: topics.title,
        area: areas.slug,
      })
      .from(tasks)
      .innerJoin(topics, eq(topics.id, tasks.topicId))
      .innerJoin(areas, eq(areas.id, topics.areaId))
      .where(inArray(tasks.id, fixedTaskIds))) {
      if (t.status === "done" || t.status === "cancelled") continue;
      fixedTargets.set(`task:${t.id}`, t);
    }
  }

  return dueCandidates({
    now,
    users: allUsers,
    targets: [
      ...topicRows.map((t) => ({
        type: "topic" as const,
        id: t.id,
        userId: t.userId,
        topicId: t.id,
        title: t.title,
        topicTitle: t.title,
        area: t.area,
        dueAt: t.dueAt as Date,
        automatic: isAutomatic(t),
      })),
      ...taskRows
        .filter((t) => t.assignee === "user")
        .map((t) => ({
          type: "task" as const,
          id: t.id,
          userId: t.userId,
          topicId: t.topicId,
          title: t.title,
          topicTitle: t.topicTitle,
          area: t.area,
          dueAt: t.dueAt as Date,
        })),
    ],
    reminders: allReminders,
    fixedTargets,
  });
}

/**
 * Queues every reminder that is due and sends what is pending, grouped into one message per
 * user and channel. Safe to run often and concurrently: each delivery row is unique per
 * reminder occurrence and channel, and rows are claimed with a lease before sending.
 */
export async function dispatch(now = new Date()): Promise<DispatchResult> {
  const db = systemDb();
  const candidates = await loadCandidates(now);
  const rows = candidates.flatMap((c) =>
    c.channels.map((channel) => ({
      userId: c.userId,
      dedupeKey: c.dedupeKey,
      channel,
      targetType: c.targetType,
      targetId: c.targetId,
      topicId: c.topicId,
      dueAt: c.dueAt,
      fireAt: c.fireAt,
      payload: c.payload,
      nextAttemptAt: now,
    })),
  );
  const queued = rows.length
    ? (await db.insert(reminderDeliveries).values(rows).onConflictDoNothing().returning()).length
    : 0;

  // Claim pending rows (lease) so two runs never send the same delivery.
  const claimed = await db.execute<{ id: string }>(sql`
    update reminder_deliveries set
      attempts = attempts + 1,
      next_attempt_at = ${new Date(now.getTime() + LEASE_MS).toISOString()}::timestamptz
    where id in (
      select id from reminder_deliveries
      where status <> 'sent' and attempts < ${MAX_ATTEMPTS} and next_attempt_at <= ${now.toISOString()}::timestamptz
      for update skip locked
    )
    returning id`);
  const ids = [...claimed].map((r) => r.id);
  if (!ids.length) return { queued, sent: 0, failed: 0 };
  const pending = await db
    .select()
    .from(reminderDeliveries)
    .where(inArray(reminderDeliveries.id, ids));

  const groups = new Map<string, typeof pending>();
  for (const d of pending) {
    const k = `${d.userId}|${d.channel}`;
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  const userRows = await db
    .select()
    .from(users)
    .where(inArray(users.id, [...new Set(pending.map((d) => d.userId))]));
  const byId = new Map(userRows.map((u) => [u.id, u]));

  let sent = 0;
  let failed = 0;
  for (const group of groups.values()) {
    const first = group[0];
    const u = first && byId.get(first.userId);
    if (!first || !u) continue;
    const groupIds = group.map((d) => d.id);
    try {
      const msg = renderReminderMessage(group, u.timezone, now);
      if (first.channel === "email") {
        await sendEmail({ to: u.email, subject: msg.subject, text: msg.text, html: msg.html });
      } else if (first.channel === "telegram") {
        if (!u.telegramChatId) throw new Error("Telegram is not linked");
        await sendTelegram(u.telegramChatId, msg.telegram);
      } else {
        throw new Error(`unknown channel ${first.channel}`);
      }
      await db
        .update(reminderDeliveries)
        .set({ status: "sent", sentAt: new Date(), lastError: null })
        .where(inArray(reminderDeliveries.id, groupIds));
      sent += group.length;
    } catch (e) {
      const attempts = Math.max(...group.map((d) => d.attempts));
      await db
        .update(reminderDeliveries)
        .set({
          status: "failed",
          lastError: String(e instanceof Error ? e.message : e).slice(0, 500),
          // 5, 10, 20, 40 minutes.
          nextAttemptAt: new Date(now.getTime() + 5 * 60_000 * 2 ** (attempts - 1)),
        })
        .where(inArray(reminderDeliveries.id, groupIds));
      failed += group.length;
    }
  }
  return { queued, sent, failed };
}
