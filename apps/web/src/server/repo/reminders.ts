import { randomBytes } from "node:crypto";
import type { NotifyPrefs, ReminderCreate } from "@aissistance/core";
import { asc, desc, eq, inArray, or } from "drizzle-orm";
import type { Db, Tx } from "../db/client";
import { reminders, tasks, telegramLinkCodes, users } from "../db/schema";
import { logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";
import { getTask } from "./tasks";
import { hashToken } from "./tokens";
import { getTopic } from "./topics";

export type ReminderRow = typeof reminders.$inferSelect;

/** Reminders on a topic and on its tasks. */
export async function listTopicReminders(tx: Tx, topicId: string): Promise<ReminderRow[]> {
  assertId(topicId, "topic");
  const taskIds = (
    await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.topicId, topicId))
  ).map((t) => t.id);
  return tx
    .select()
    .from(reminders)
    .where(
      taskIds.length
        ? or(eq(reminders.topicId, topicId), inArray(reminders.taskId, taskIds))
        : eq(reminders.topicId, topicId),
    )
    .orderBy(desc(reminders.leadDays), asc(reminders.remindAt));
}

export function listReminders(tx: Tx) {
  return tx.select().from(reminders).orderBy(asc(reminders.createdAt));
}

export async function createReminder(
  tx: Tx,
  actor: Actor,
  input: ReminderCreate,
): Promise<ReminderRow> {
  const topicId = input.topic_id
    ? (await getTopic(tx, input.topic_id)).id
    : (await getTask(tx, input.task_id ?? "")).topicId;
  const [row] = await tx
    .insert(reminders)
    .values({
      userId: actor.userId,
      topicId: input.topic_id ?? null,
      taskId: input.task_id ?? null,
      leadDays: input.lead_days ?? null,
      remindAt: input.remind_at ?? null,
      channels: input.channels ?? null,
      note: input.note ?? null,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  await logActivity(tx, actor, {
    action: "reminder.create",
    targetType: "reminder",
    targetId: row.id,
    topicId,
    diff: { lead_days: row.leadDays, remind_at: row.remindAt, task_id: row.taskId },
  });
  return row;
}

export async function deleteReminder(tx: Tx, actor: Actor, id: string): Promise<void> {
  assertId(id, "reminder");
  const [row] = await tx.delete(reminders).where(eq(reminders.id, id)).returning();
  if (!row) throw new NotFoundError("reminder");
  const topicId = row.topicId ?? (row.taskId ? (await getTask(tx, row.taskId)).topicId : null);
  await logActivity(tx, actor, {
    action: "reminder.delete",
    targetType: "reminder",
    targetId: id,
    topicId,
    diff: { lead_days: row.leadDays, remind_at: row.remindAt },
  });
}

/* ---------- Notification preferences ---------- */

export async function getNotifySettings(tx: Tx, userId: string) {
  const [u] = await tx
    .select({
      email: users.email,
      timezone: users.timezone,
      notifyChannels: users.notifyChannels,
      defaultLeadDays: users.defaultLeadDays,
      notifyHour: users.notifyHour,
      telegramChatId: users.telegramChatId,
      calendarTokenHash: users.calendarTokenHash,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!u) throw new NotFoundError("user");
  return {
    ...u,
    telegramLinked: Boolean(u.telegramChatId),
    calendarEnabled: Boolean(u.calendarTokenHash),
  };
}

export async function saveNotifyPrefs(tx: Tx, actor: Actor, prefs: NotifyPrefs) {
  const [u] = await tx
    .select({ telegramChatId: users.telegramChatId })
    .from(users)
    .where(eq(users.id, actor.userId));
  // Telegram can only be on once the bot is linked.
  const channels = prefs.notify_channels.filter((c) => c !== "telegram" || u?.telegramChatId);
  await tx
    .update(users)
    .set({
      notifyChannels: channels,
      defaultLeadDays: prefs.default_lead_days,
      notifyHour: prefs.notify_hour,
    })
    .where(eq(users.id, actor.userId));
  await logActivity(tx, actor, {
    action: "settings.notify",
    targetType: "user",
    targetId: actor.userId,
    diff: { ...prefs, notify_channels: channels },
  });
}

/** Creates (or replaces) the private calendar feed secret and returns it once. */
export async function rotateCalendarToken(tx: Tx, actor: Actor): Promise<string> {
  const secret = `cal_${randomBytes(24).toString("base64url")}`;
  await tx
    .update(users)
    .set({ calendarTokenHash: hashToken(secret) })
    .where(eq(users.id, actor.userId));
  await logActivity(tx, actor, {
    action: "settings.calendar_rotate",
    targetType: "user",
    targetId: actor.userId,
    diff: {},
  });
  return secret;
}

export async function disableCalendar(tx: Tx, actor: Actor) {
  await tx.update(users).set({ calendarTokenHash: null }).where(eq(users.id, actor.userId));
}

const LINK_CODE_TTL_MS = 15 * 60_000;

/**
 * One-time code the user sends to the bot ("/start CODE"). The table is privileged-only, so
 * this runs on the system connection and takes the user id explicitly.
 */
export async function createTelegramLinkCode(db: Db | Tx, userId: string) {
  const code = randomBytes(6).toString("base64url").replace(/[-_]/g, "x").toUpperCase();
  await db.delete(telegramLinkCodes).where(eq(telegramLinkCodes.userId, userId));
  await db.insert(telegramLinkCodes).values({
    codeHash: hashToken(code),
    userId,
    expiresAt: new Date(Date.now() + LINK_CODE_TTL_MS),
  });
  return code;
}

export async function unlinkTelegram(tx: Tx, actor: Actor) {
  const [u] = await tx
    .select({ notifyChannels: users.notifyChannels })
    .from(users)
    .where(eq(users.id, actor.userId));
  await tx
    .update(users)
    .set({
      telegramChatId: null,
      notifyChannels: (u?.notifyChannels ?? []).filter((c) => c !== "telegram"),
    })
    .where(eq(users.id, actor.userId));
}
