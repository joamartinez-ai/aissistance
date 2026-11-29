import { makeUser } from "@/test/helpers";
import { entryCreateSchema, taskCreateSchema, topicCreateSchema } from "@aissistance/core";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, withUser } from "../db/client";
import { listTopicActivity } from "./activity";
import { type Actor, NotFoundError } from "./actor";
import { createEntry } from "./entries";
import { linkContact, listTopicContacts, upsertContact } from "./reference";
import { createTask, listTasks, updateTask } from "./tasks";
import { createTopic, getTopic, listTopics, updateTopic } from "./topics";

afterAll(closeDb);

const actorFor = (userId: string): Actor => ({ type: "user", userId, label: "me@example.com" });

describe("topics, tasks and entries", () => {
  it("creates a topic, logs activity and updates it with a diff", async () => {
    const uid = await makeUser();
    const actor = actorFor(uid);
    const topic = await withUser(uid, (tx) =>
      createTopic(tx, actor, topicCreateSchema.parse({ area: "health", title: "Dentista" })),
    );
    expect(topic.areaSlug).toBe("health");
    await withUser(uid, (tx) =>
      updateTopic(tx, { ...actor, reason: "cambio de prioridad" }, topic.id, {
        title: "Dentista anual",
        tags: ["salud"],
      }),
    );
    const log = await withUser(uid, (tx) => listTopicActivity(tx, topic.id));
    expect(log.map((l) => l.action)).toEqual(["topic.update", "topic.create"]);
    expect(log[0]?.diff).toMatchObject({ title: ["Dentista", "Dentista anual"] });
    expect(log[0]?.reason).toBe("cambio de prioridad");
  });

  it("completes tasks and closes a cycle from an entry", async () => {
    const uid = await makeUser();
    const actor = actorFor(uid);
    const topic = await withUser(uid, (tx) =>
      createTopic(
        tx,
        actor,
        topicCreateSchema.parse({ area: "vehicles", title: "VTV", next_due_at: "2026-12-01" }),
      ),
    );
    const task = await withUser(uid, (tx) =>
      createTask(tx, actor, topic.id, taskCreateSchema.parse({ title: "Sacar turno" })),
    );
    const done = await withUser(uid, (tx) => updateTask(tx, actor, task.id, { status: "done" }));
    expect(done.completedAt).toBeInstanceOf(Date);
    await withUser(uid, (tx) =>
      createEntry(
        tx,
        actor,
        topic.id,
        entryCreateSchema.parse({
          summary: "VTV aprobada",
          occurred_at: "2026-11-28",
          completes_cycle: true,
        }),
      ),
    );
    const after = await withUser(uid, (tx) => getTopic(tx, topic.id));
    expect(after.lastDoneAt?.toISOString()).toBe("2026-11-28T12:00:00.000Z");
    expect(await withUser(uid, (tx) => listTasks(tx, topic.id))).toHaveLength(1);
  });

  it("filters topics by area, tag and search text", async () => {
    const uid = await makeUser();
    const actor = actorFor(uid);
    await withUser(uid, async (tx) => {
      await createTopic(
        tx,
        actor,
        topicCreateSchema.parse({ area: "pets", title: "Vacuna Luna", tags: "luna" }),
      );
      await createTopic(tx, actor, topicCreateSchema.parse({ area: "home", title: "Matafuegos" }));
    });
    const pets = await withUser(uid, (tx) => listTopics(tx, { area: "pets" }));
    expect(pets.map((t) => t.title)).toEqual(["Vacuna Luna"]);
    expect(await withUser(uid, (tx) => listTopics(tx, { tag: "luna" }))).toHaveLength(1);
    expect(await withUser(uid, (tx) => listTopics(tx, { q: "mata" }))).toHaveLength(1);
  });
});

describe("isolation between users", () => {
  it("cannot read, update or attach to another user's topic", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const topic = await withUser(a, (tx) =>
      createTopic(tx, actorFor(a), topicCreateSchema.parse({ area: "health", title: "Privado" })),
    );
    await expect(withUser(b, (tx) => getTopic(tx, topic.id))).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      withUser(b, (tx) => updateTopic(tx, actorFor(b), topic.id, { title: "x" })),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      withUser(b, (tx) =>
        createTask(tx, actorFor(b), topic.id, taskCreateSchema.parse({ title: "x" })),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(await withUser(b, (tx) => listTopics(tx))).toHaveLength(0);
  });

  it("cannot link another user's contact", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const contact = await withUser(a, (tx) =>
      upsertContact(tx, actorFor(a), { name: "Dr. A", kind: "provider" }),
    );
    const topic = await withUser(b, (tx) =>
      createTopic(tx, actorFor(b), topicCreateSchema.parse({ area: "health", title: "B" })),
    );
    await expect(
      withUser(b, (tx) => linkContact(tx, actorFor(b), topic.id, contact.id)),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(await withUser(b, (tx) => listTopicContacts(tx, topic.id))).toHaveLength(0);
  });

  it("treats malformed ids as not found", async () => {
    const a = await makeUser();
    await expect(withUser(a, (tx) => getTopic(tx, "nope"))).rejects.toBeInstanceOf(NotFoundError);
  });
});
