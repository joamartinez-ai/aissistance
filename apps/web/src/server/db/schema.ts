import {
  bigint,
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  timezone: text("timezone").notNull().default("America/Argentina/Buenos_Aires"),
  locale: text("locale").notNull().default("es"),
  notifyChannels: text("notify_channels").array().notNull().default(["email"]),
  defaultLeadDays: integer("default_lead_days").array().notNull().default([7, 1]),
  notifyHour: integer("notify_hour").notNull().default(9),
  telegramChatId: text("telegram_chat_id"),
  calendarTokenHash: text("calendar_token_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loginCodes = pgTable("login_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const areas = pgTable("areas", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  icon: text("icon").notNull(),
  sortOrder: integer("sort_order").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Link = { label: string; url: string };

export const topics = pgTable("topics", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  areaId: uuid("area_id").notNull(),
  title: text("title").notNull(),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  tags: text("tags").array().notNull().default([]),
  recurrenceRule: text("recurrence_rule"),
  recurrenceAnchor: text("recurrence_anchor").notNull().default("completion"),
  nextDueAt: timestamp("next_due_at", { withTimezone: true }),
  lastDoneAt: timestamp("last_done_at", { withTimezone: true }),
  playbookSlug: text("playbook_slug"),
  attributes: jsonb("attributes").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  title: text("title").notNull(),
  status: text("status").notNull().default("todo"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  assignee: text("assignee").notNull().default("user"),
  sortOrder: integer("sort_order").notNull().default(0),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const entries = pgTable("entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  kind: text("kind").notNull().default("note"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  summary: text("summary").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  links: jsonb("links").$type<Link[]>().notNull().default([]),
  completesCycle: boolean("completes_cycle").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const contacts = pgTable("contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("provider"),
  specialty: text("specialty"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  url: text("url"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const topicContacts = pgTable("topic_contacts", {
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  contactId: uuid("contact_id").notNull(),
});

export const accountRefs = pgTable("account_refs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  provider: text("provider").notNull(),
  usernameHint: text("username_hint"),
  url: text("url"),
  status: text("status").notNull().default("exists"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const activityLog = pgTable("activity_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  actorType: text("actor_type").notNull(),
  actorTokenId: uuid("actor_token_id"),
  actorLabel: text("actor_label").notNull(),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: uuid("target_id"),
  topicId: uuid("topic_id"),
  diff: jsonb("diff").$type<Record<string, unknown>>().notNull().default({}),
  reason: text("reason"),
  sourceUrl: text("source_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentTokens = pgTable("agent_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  tokenPrefix: text("token_prefix").notNull(),
  tokenHash: text("token_hash").notNull(),
  scopes: text("scopes").array().notNull().default([]),
  autonomy: text("autonomy").notNull().default("propose"),
  writesPerMinute: integer("writes_per_minute").notNull().default(60),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  requestCount: bigint("request_count", { mode: "number" }).notNull().default(0),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const changeProposals = pgTable("change_proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  tokenId: uuid("token_id").notNull(),
  operation: text("operation").notNull(),
  payload: jsonb("payload").$type<{ params: Record<string, string>; body: unknown }>().notNull(),
  summary: text("summary").notNull(),
  reason: text("reason"),
  sourceUrl: text("source_url"),
  status: text("status").notNull().default("pending"),
  result: jsonb("result"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});

export const idempotencyKeys = pgTable("idempotency_keys", {
  tokenId: uuid("token_id").notNull(),
  key: text("key").notNull(),
  requestHash: text("request_hash").notNull(),
  statusCode: integer("status_code").notNull(),
  response: jsonb("response").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const blocks = pgTable("blocks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  key: text("key").notNull(),
  type: text("type").notNull(),
  schemaVersion: integer("schema_version").notNull().default(1),
  title: text("title"),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  sources: text("sources").array().notNull().default([]),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  writtenByTokenId: uuid("written_by_token_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What a delivery says, captured when it is created so retries send the same message. */
export type DeliveryPayload = {
  title?: string;
  topic_title?: string;
  area?: string;
  due_at?: string | null;
  lead_days?: number | null;
  note?: string | null;
};

export const reminders = pgTable("reminders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id"),
  taskId: uuid("task_id"),
  leadDays: integer("lead_days"),
  remindAt: timestamp("remind_at", { withTimezone: true }),
  channels: text("channels").array(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const reminderDeliveries = pgTable("reminder_deliveries", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  channel: text("channel").notNull(),
  targetType: text("target_type").notNull(),
  targetId: uuid("target_id").notNull(),
  topicId: uuid("topic_id"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  fireAt: timestamp("fire_at", { withTimezone: true }).notNull(),
  payload: jsonb("payload").$type<DeliveryPayload>().notNull().default({}),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  lastError: text("last_error"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const telegramLinkCodes = pgTable("telegram_link_codes", {
  codeHash: text("code_hash").primaryKey(),
  userId: uuid("user_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const metrics = pgTable("metrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  topicId: uuid("topic_id"),
  key: text("key").notNull(),
  label: text("label").notNull(),
  period: text("period").notNull(),
  value: numeric("value", { mode: "number" }).notNull(),
  unit: text("unit").notNull().default("ARS"),
  breakdown: jsonb("breakdown").$type<{ label: string; value: number }[]>().notNull().default([]),
  note: text("note"),
  writtenByTokenId: uuid("written_by_token_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
