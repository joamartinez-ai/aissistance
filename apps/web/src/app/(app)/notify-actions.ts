"use server";

import { m } from "@/i18n";
import { type FormState, formToObject } from "@/lib/forms";
import { invalid } from "@/lib/invalid";
import { requireActor } from "@/server/auth/actor";
import { systemDb, withUser } from "@/server/db/client";
import { sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { sendTelegram } from "@/server/notify/telegram";
import * as repo from "@/server/repo/reminders";
import {
  NOTIFY_CHANNELS,
  notifyPrefsSchema,
  reminderCreateSchema,
  zonedTime,
} from "@aissistance/core";
import { revalidatePath } from "next/cache";

const LOCAL_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

export async function createReminderAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const obj = formToObject(fd);
  const topicId = String(obj.return_topic_id ?? "");
  obj.return_topic_id = undefined;
  // <input type="datetime-local"> has no timezone: read it in the user's.
  const local = LOCAL_DATETIME.exec(String(obj.remind_at ?? ""));
  if (local) {
    const user = await withUser(actor.userId, (tx) => repo.getNotifySettings(tx, actor.userId));
    obj.remind_at = zonedTime(
      local[1] as string,
      Number(local[2]),
      user.timezone,
      Number(local[3]),
    ).toISOString();
  }
  if (obj.channels !== undefined && !Array.isArray(obj.channels)) obj.channels = [obj.channels];
  const parsed = reminderCreateSchema.safeParse(obj);
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) => repo.createReminder(tx, actor, parsed.data));
  revalidatePath(`/topics/${topicId}`);
  return { ok: true };
}

export async function deleteReminderAction(fd: FormData) {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => repo.deleteReminder(tx, actor, String(fd.get("id"))));
  revalidatePath(`/topics/${String(fd.get("topic_id"))}`);
}

export async function saveNotifyPrefsAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const parsed = notifyPrefsSchema.safeParse({
    notify_channels: fd.getAll("notify_channels"),
    default_lead_days: fd.get("default_lead_days") ?? "",
    notify_hour: fd.get("notify_hour"),
  });
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) => repo.saveNotifyPrefs(tx, actor, parsed.data));
  revalidatePath("/settings");
  return { ok: true };
}

/** Sends a test message on every configured channel and reports what happened. */
export async function sendTestNotificationAction(_: FormState): Promise<FormState> {
  const actor = await requireActor();
  const s = await withUser(actor.userId, (tx) => repo.getNotifySettings(tx, actor.userId));
  const results: string[] = [];
  for (const c of s.notifyChannels.filter((c) =>
    (NOTIFY_CHANNELS as readonly string[]).includes(c),
  )) {
    try {
      if (c === "email") {
        await sendEmail({
          to: s.email,
          subject: m.notify.testSubject,
          text: `${m.notify.testBody}\n\n${env().APP_URL}/settings`,
        });
      } else if (c === "telegram" && s.telegramChatId) {
        await sendTelegram(s.telegramChatId, m.notify.testBody);
      }
      results.push(`${m.reminders.channels[c]}: ✓`);
    } catch (e) {
      results.push(`${m.reminders.channels[c]}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { ok: true, data: { result: results.join(" · ") || m.reminders.defaults([]) } };
}

export async function telegramLinkAction(_: FormState): Promise<FormState> {
  const actor = await requireActor();
  const code = await repo.createTelegramLinkCode(systemDb(), actor.userId);
  return { ok: true, data: { code } };
}

export async function telegramUnlinkAction() {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => repo.unlinkTelegram(tx, actor));
  revalidatePath("/settings");
}

export async function calendarRotateAction(_: FormState): Promise<FormState> {
  const actor = await requireActor();
  const secret = await withUser(actor.userId, (tx) => repo.rotateCalendarToken(tx, actor));
  return { ok: true, data: { url: `${env().APP_URL}/api/calendar/${secret}.ics` } };
}

export async function calendarDisableAction() {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => repo.disableCalendar(tx, actor));
  revalidatePath("/settings");
}
