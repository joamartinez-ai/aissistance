import { z } from "zod";
import { AREA_SLUGS } from "./areas";
import { PAYMENT_METHODS } from "./payments";
import { RuleError, normalizeRule } from "./recurrence";

/** Treats "" and null as "not provided", which is what HTML forms send for empty fields. */
const blankToUndef = (v: unknown) => (v === "" || v === null ? undefined : v);
const optional = <T extends z.ZodTypeAny>(s: T) => z.preprocess(blankToUndef, s.optional());
/** Like optional(), but an explicit empty value means "clear it" (null) on updates. */
const clearable = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (v === "" ? null : v), s.nullable().optional());

const text = (max: number) => z.string().trim().max(max);

/** A supported RRULE, stored in canonical form. */
const recurrenceRule = text(500).transform((v, ctx) => {
  try {
    return normalizeRule(v);
  } catch (e) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: e instanceof RuleError ? e.message : "invalid recurrence rule",
    });
    return z.NEVER;
  }
});
/**
 * Accepts ISO timestamps or plain dates. A plain date ("2026-12-10") becomes noon UTC, which
 * is the same calendar day in every timezone from UTC-11 to UTC+11.
 */
export const isoDate = z.preprocess(
  (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v),
  z.coerce.date(),
);

/** Only links people can safely click: https (and http for local tools). */
export const safeUrl = z
  .string()
  .trim()
  .url()
  .max(2000)
  .refine((u) => /^https?:\/\//i.test(u), { message: "Only http(s) links are allowed" });

const tags = z.preprocess(
  (v) =>
    typeof v === "string"
      ? v
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : v,
  z.array(text(40).toLowerCase().min(1)).max(20),
);

export const TOPIC_STATUSES = ["active", "paused", "done", "archived"] as const;
export const TASK_STATUSES = ["todo", "in_progress", "waiting", "done", "cancelled"] as const;
export const ACCOUNT_STATUSES = ["exists", "needed", "pending"] as const;

/** Free-form attributes, except that a payment method, when given, must be a known one. */
const attributes = z.record(z.unknown()).superRefine((a, ctx) => {
  const m = a.payment_method;
  if (m != null && m !== "" && !(PAYMENT_METHODS as readonly unknown[]).includes(m)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payment_method"],
      message: `payment_method must be one of ${PAYMENT_METHODS.join(", ")}`,
    });
  }
});

export const topicCreateSchema = z.object({
  area: z.enum(AREA_SLUGS),
  title: text(200).min(1),
  notes: optional(text(5000)),
  status: z.enum(TOPIC_STATUSES).default("active"),
  tags: tags.default([]),
  next_due_at: optional(isoDate),
  recurrence_rule: optional(recurrenceRule),
  recurrence_anchor: z.enum(["completion", "schedule"]).default("completion"),
  playbook_slug: optional(text(120)),
  attributes: attributes.default({}),
});
export type TopicCreate = z.infer<typeof topicCreateSchema>;

export const topicUpdateSchema = z.object({
  area: z.enum(AREA_SLUGS).optional(),
  title: text(200).min(1).optional(),
  notes: clearable(text(5000)),
  status: z.enum(TOPIC_STATUSES).optional(),
  tags: tags.optional(),
  next_due_at: clearable(isoDate),
  last_done_at: clearable(isoDate),
  recurrence_rule: clearable(recurrenceRule),
  recurrence_anchor: z.enum(["completion", "schedule"]).optional(),
  playbook_slug: clearable(text(120)),
  attributes: attributes.optional(),
});
export type TopicUpdate = z.infer<typeof topicUpdateSchema>;

export const taskCreateSchema = z.object({
  title: text(300).min(1),
  status: z.enum(TASK_STATUSES).default("todo"),
  due_at: optional(isoDate),
  assignee: z.enum(["user", "agent"]).default("user"),
});
export type TaskCreate = z.infer<typeof taskCreateSchema>;

export const taskUpdateSchema = z.object({
  title: text(300).min(1).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  due_at: clearable(isoDate),
  assignee: z.enum(["user", "agent"]).optional(),
  sort_order: z.number().int().optional(),
});
export type TaskUpdate = z.infer<typeof taskUpdateSchema>;

export const linkSchema = z.object({ label: text(120).min(1), url: safeUrl });

export const entryCreateSchema = z.object({
  kind: text(60).min(1).default("note"),
  occurred_at: optional(isoDate),
  summary: text(2000).min(1),
  data: z.record(z.unknown()).default({}),
  links: z.array(linkSchema).max(20).default([]),
  completes_cycle: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});
export type EntryCreate = z.infer<typeof entryCreateSchema>;

/** Field names that suggest a secret. Accounts never store credentials. */
const SECRET_HINT = /pass(word)?|contrase|clave|pin|cvv|secret|token/i;

export const accountSchema = z
  .object({
    provider: text(200).min(1),
    username_hint: optional(text(200)),
    url: optional(safeUrl),
    status: z.enum(ACCOUNT_STATUSES).default("exists"),
    notes: optional(text(2000)),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.notes && SECRET_HINT.test(v.notes) && /[:=]\s*\S{4,}/.test(v.notes)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["notes"],
        message: "Notes look like they contain a password. Never store credentials here.",
      });
    }
    if (v.notes && /\b(?:\d[ -]?){13,19}\b/.test(v.notes)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["notes"],
        message: "Notes look like they contain a card number.",
      });
    }
  });
export type AccountInput = z.infer<typeof accountSchema>;

export const contactSchema = z.object({
  name: text(200).min(1),
  kind: text(60).min(1).default("provider"),
  specialty: optional(text(200)),
  address: optional(text(500)),
  phone: optional(text(40)),
  email: optional(z.string().trim().email().max(254)),
  url: optional(safeUrl),
  notes: optional(text(2000)),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const documentSchema = z.object({
  title: text(200).min(1),
  url: safeUrl,
  expires_at: optional(isoDate),
});
export type DocumentInput = z.infer<typeof documentSchema>;

/** Flattens Zod errors to { field: message } for forms and API responses. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}
