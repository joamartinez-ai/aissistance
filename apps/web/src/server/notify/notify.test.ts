import { GET as calendarFeed } from "@/app/api/calendar/[file]/route";
import { GET as cronRoute } from "@/app/api/cron/dispatch/route";
import { POST as telegramWebhook } from "@/app/api/telegram/webhook/route";
import { POST as postReminder } from "@/app/api/v1/reminders/route";
import { noParams, req, tokenFor } from "@/test/api";
import { makeUser } from "@/test/helpers";
import {
  entryCreateSchema,
  reminderCreateSchema,
  taskCreateSchema,
  topicCreateSchema,
} from "@aissistance/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, systemDb, withUser } from "../db/client";
import { reminderDeliveries, users } from "../db/schema";
import type { Actor } from "../repo/actor";
import { createEntry } from "../repo/entries";
import { createReminder, createTelegramLinkCode, rotateCalendarToken } from "../repo/reminders";
import { createTask } from "../repo/tasks";
import { createTopic, getTopic } from "../repo/topics";
import { dispatch } from "./dispatch";

const mocks = vi.hoisted(() => {
  process.env.CRON_SECRET = "cron-secret-for-tests-123";
  process.env.TELEGRAM_WEBHOOK_SECRET = "telegram-secret-for-tests";
  return { email: vi.fn(async () => {}), telegram: vi.fn(async () => {}) };
});
vi.mock("../email/send", () => ({ sendEmail: mocks.email }));
vi.mock("./telegram", async (orig) => ({
  ...(await orig<typeof import("./telegram")>()),
  sendTelegram: mocks.telegram,
}));

afterAll(closeDb);
beforeEach(() => {
  mocks.email.mockReset();
  mocks.email.mockImplementation(async () => {});
  mocks.telegram.mockReset();
});

const actorFor = (userId: string): Actor => ({ type: "user", userId, label: "me" });

async function topicDue(uid: string, due: string, title = "VTV") {
  return withUser(uid, (tx) =>
    createTopic(
      tx,
      actorFor(uid),
      topicCreateSchema.parse({ area: "vehicles", title, next_due_at: due }),
    ),
  );
}

const keysFor = async (uid: string) =>
  (await systemDb().select().from(reminderDeliveries).where(eq(reminderDeliveries.userId, uid)))
    .filter((d) => d.status === "sent")
    .map((d) => `${d.dedupeKey.split(":").slice(-1)[0]}:${d.channel}`)
    .sort();

// Dates far in the future so other tests' data never matches the same instants.
describe("reminder dispatch", () => {
  it("sends default reminders once, at 9 local time, 7 and 1 days before", async () => {
    const uid = await makeUser();
    await topicDue(uid, "2031-03-15");
    await dispatch(new Date("2031-03-08T11:59:00Z")); // 08:59 in Buenos Aires
    expect(await keysFor(uid)).toEqual([]);
    await dispatch(new Date("2031-03-08T12:05:00Z"));
    await dispatch(new Date("2031-03-08T12:10:00Z"));
    expect(await keysFor(uid)).toEqual(["7:email"]);
    await dispatch(new Date("2031-03-14T12:05:00Z"));
    expect(await keysFor(uid)).toEqual(["1:email", "7:email"]);
    const mine = mocks.email.mock.calls.filter(
      (c) => (c as unknown as [{ subject: string }])[0].subject === "Recordatorio: VTV",
    );
    expect(mine.length).toBeGreaterThanOrEqual(2);
  });

  it("sends no default reminders for automatic payments", async () => {
    const uid = await makeUser();
    await withUser(uid, (tx) =>
      createTopic(
        tx,
        actorFor(uid),
        topicCreateSchema.parse({
          area: "home",
          title: "Luz",
          next_due_at: "2031-04-15",
          attributes: { payment_method: "auto_debit" },
        }),
      ),
    );
    await dispatch(new Date("2031-04-08T12:05:00Z"));
    await dispatch(new Date("2031-04-14T12:05:00Z"));
    expect(await keysFor(uid)).toEqual([]);
  });

  it("uses the topic's own reminders instead of the defaults, and skips missed ones", async () => {
    const uid = await makeUser();
    const topic = await topicDue(uid, "2031-05-20");
    await withUser(uid, (tx) =>
      createReminder(
        tx,
        actorFor(uid),
        reminderCreateSchema.parse({ topic_id: topic.id, lead_days: 30 }),
      ),
    );
    await withUser(uid, (tx) =>
      createReminder(
        tx,
        actorFor(uid),
        reminderCreateSchema.parse({ topic_id: topic.id, lead_days: 3 }),
      ),
    );
    // The first run is already past both: only the closest one (3 days) is sent.
    await dispatch(new Date("2031-05-17T15:00:00Z"));
    await dispatch(new Date("2031-05-19T15:00:00Z")); // a default "1 day before" would fire here
    expect(await keysFor(uid)).toEqual(["3:email"]);
  });

  it("groups reminders into one message per channel and retries failures", async () => {
    const uid = await makeUser();
    await topicDue(uid, "2031-07-10", "Seguro");
    const t = await topicDue(uid, "2031-07-10", "Patente");
    await withUser(uid, (tx) =>
      createTask(
        tx,
        actorFor(uid),
        t.id,
        taskCreateSchema.parse({ title: "Pagar", due_at: "2031-07-10" }),
      ),
    );
    mocks.email.mockImplementation(async (...args: unknown[]) => {
      const [e] = args as [{ to: string }];
      if (e.to.startsWith("test-")) throw new Error("provider down");
    });
    const now = new Date("2031-07-09T12:05:00Z");
    await dispatch(now);
    const failed = await systemDb()
      .select()
      .from(reminderDeliveries)
      .where(eq(reminderDeliveries.userId, uid));
    expect(failed).toHaveLength(3);
    expect(failed.every((d) => d.status === "failed" && d.lastError === "provider down")).toBe(
      true,
    );

    mocks.email.mockImplementation(async () => {});
    await dispatch(new Date(now.getTime() + 60_000)); // still backing off
    expect(await keysFor(uid)).toEqual([]);
    mocks.email.mockClear();
    await dispatch(new Date(now.getTime() + 6 * 60_000));
    expect(await keysFor(uid)).toHaveLength(3);
    const [[msg]] = mocks.email.mock.calls.filter(
      (c) => (c as unknown as [{ subject: string }])[0].subject === "Tenés 3 recordatorios",
    ) as unknown as [[{ text: string }]];
    expect(msg.text).toContain("Pagar (Patente)");
  });

  it("protects the cron endpoint with CRON_SECRET", async () => {
    const res = await cronRoute(new Request("http://localhost/api/cron/dispatch"));
    expect(res.status).toBe(401);
    const ok = await cronRoute(
      new Request("http://localhost/api/cron/dispatch", {
        headers: { authorization: "Bearer cron-secret-for-tests-123" },
      }),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toHaveProperty("sent");
  });
});

describe("recurrence", () => {
  it("moves the next due date when an entry completes the cycle", async () => {
    const uid = await makeUser();
    const topic = await withUser(uid, (tx) =>
      createTopic(
        tx,
        actorFor(uid),
        topicCreateSchema.parse({
          area: "health",
          title: "Dentista",
          next_due_at: "2026-03-01",
          recurrence_rule: "RRULE:freq=monthly;interval=6",
        }),
      ),
    );
    expect(topic.recurrenceRule).toBe("FREQ=MONTHLY;INTERVAL=6");
    await withUser(uid, (tx) =>
      createEntry(
        tx,
        actorFor(uid),
        topic.id,
        entryCreateSchema.parse({
          summary: "Limpieza",
          occurred_at: "2026-03-04",
          completes_cycle: true,
        }),
      ),
    );
    const after = await withUser(uid, (tx) => getTopic(tx, topic.id));
    expect(after.nextDueAt?.toISOString()).toBe("2026-09-04T12:00:00.000Z");
    expect(() =>
      topicCreateSchema.parse({ area: "health", title: "x", recurrence_rule: "every day" }),
    ).toThrow();
  });
});

describe("reminders API", () => {
  it("creates reminders for agents and validates the timing", async () => {
    const uid = await makeUser();
    const topic = await topicDue(uid, "2031-10-01");
    const secret = await tokenFor(uid, { scopes: ["read", "reminders:write"] });
    const post = (json: unknown) =>
      postReminder(req("/reminders", secret, { method: "POST", json }), noParams);
    const ok = await post({ topic_id: topic.id, lead_days: 14, note: "Sacar turno antes" });
    expect(ok.status).toBe(201);
    expect((await ok.json()).lead_days).toBe(14);
    expect((await post({ topic_id: topic.id, lead_days: 1, remind_at: "2031-09-01" })).status).toBe(
      422,
    );
    expect((await post({ lead_days: 1 })).status).toBe(422);
  });
});

describe("channels", () => {
  it("links Telegram with a one-time code through the webhook", async () => {
    const uid = await makeUser();
    const code = await createTelegramLinkCode(systemDb(), uid);
    const call = (text: string, secret = "telegram-secret-for-tests") =>
      telegramWebhook(
        new Request("http://localhost/api/telegram/webhook", {
          method: "POST",
          headers: {
            "x-telegram-bot-api-secret-token": secret,
            "content-type": "application/json",
          },
          body: JSON.stringify({ message: { chat: { id: 4242 }, text } }),
        }),
      );
    expect((await call(`/start ${code}`, "wrong")).status).toBe(401);
    expect((await call(`/start ${code}`)).status).toBe(200);
    const [u] = await systemDb().select().from(users).where(eq(users.id, uid));
    expect(u?.telegramChatId).toBe("4242");
    expect(u?.notifyChannels).toEqual(expect.arrayContaining(["email", "telegram"]));
    // Codes work once.
    await call(`/start ${code}`);
    expect(mocks.telegram).toHaveBeenLastCalledWith(
      "4242",
      expect.stringContaining("no es válido"),
    );
    await call("/stop");
    const [after] = await systemDb().select().from(users).where(eq(users.id, uid));
    expect(after?.telegramChatId).toBeNull();
    expect(after?.notifyChannels).toEqual(["email"]);
  });

  it("serves a private calendar feed that stops working after rotation", async () => {
    const uid = await makeUser();
    await topicDue(uid, "2031-09-01", "Pasaporte");
    const secret = await withUser(uid, (tx) => rotateCalendarToken(tx, actorFor(uid)));
    const feed = (s: string) =>
      calendarFeed(new Request(`http://localhost/api/calendar/${s}.ics`), {
        params: Promise.resolve({ file: `${s}.ics` }),
      });
    const res = await feed(secret);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("SUMMARY:Pasaporte");
    expect(body).toContain("DTSTART;VALUE=DATE:20310901");
    await withUser(uid, (tx) => rotateCalendarToken(tx, actorFor(uid)));
    expect((await feed(secret)).status).toBe(404);
  });
});
