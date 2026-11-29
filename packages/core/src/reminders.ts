import { z } from "zod";
import { addDays, localDay, zonedTime } from "./recurrence";
import { isoDate } from "./schemas";

/** Channels that push a message. The calendar feed is pulled, so it is not one of them. */
export const NOTIFY_CHANNELS = ["email", "telegram"] as const;
export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number];

const blank = (v: unknown) => (v === "" || v === null ? undefined : v);

export const reminderCreateSchema = z
  .object({
    topic_id: z.preprocess(blank, z.string().uuid().optional()),
    task_id: z.preprocess(blank, z.string().uuid().optional()),
    lead_days: z.preprocess(blank, z.coerce.number().int().min(0).max(365).optional()),
    remind_at: z.preprocess(blank, isoDate.optional()),
    channels: z.array(z.enum(NOTIFY_CHANNELS)).min(1).max(NOTIFY_CHANNELS.length).optional(),
    note: z.preprocess(blank, z.string().trim().max(500).optional()),
  })
  .superRefine((r, ctx) => {
    if (Boolean(r.topic_id) === Boolean(r.task_id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["topic_id"],
        message: "Give exactly one of topic_id or task_id",
      });
    }
    if ((r.lead_days === undefined) === (r.remind_at === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["lead_days"],
        message: "Give exactly one of lead_days or remind_at",
      });
    }
  });
export type ReminderCreate = z.infer<typeof reminderCreateSchema>;

/** "7, 1" from a form, or [7, 1] from JSON: distinct, sorted from earliest to latest. */
const leadDaysList = z.preprocess(
  (v) =>
    typeof v === "string"
      ? v
          .split(/[,\s]+/)
          .filter(Boolean)
          .map(Number)
      : v,
  z
    .array(z.number().int().min(0).max(365))
    .max(5)
    .transform((a) => [...new Set(a)].sort((x, y) => y - x)),
);

export const notifyPrefsSchema = z.object({
  notify_channels: z.preprocess(
    (v) => (typeof v === "string" ? [v] : (v ?? [])),
    z.array(z.enum(NOTIFY_CHANNELS)).max(NOTIFY_CHANNELS.length),
  ),
  default_lead_days: leadDaysList,
  notify_hour: z.coerce.number().int().min(0).max(23),
});
export type NotifyPrefs = z.infer<typeof notifyPrefsSchema>;

/** When a "N days before" reminder fires: that local day at the user's notify hour. */
export function leadFireAt(dueAt: Date, leadDays: number, hour: number, tz: string): Date {
  return zonedTime(addDays(localDay(dueAt, tz), -leadDays), hour, tz);
}
