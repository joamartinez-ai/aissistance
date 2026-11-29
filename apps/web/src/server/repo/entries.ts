import type { EntryCreate } from "@aissistance/core";
import { desc, eq, gte } from "drizzle-orm";
import type { Tx } from "../db/client";
import { entries, topics } from "../db/schema";
import { logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";
import { getTopic } from "./topics";

export type EntryRow = typeof entries.$inferSelect;

export function listEntries(tx: Tx, topicId: string) {
  return tx
    .select()
    .from(entries)
    .where(eq(entries.topicId, topicId))
    .orderBy(desc(entries.occurredAt));
}

export function listRecentEntries(tx: Tx, since: Date) {
  return tx
    .select()
    .from(entries)
    .where(gte(entries.occurredAt, since))
    .orderBy(desc(entries.occurredAt));
}

/**
 * Computes the topic's next due date after a cycle completes. Replaced by the RRULE engine
 * in M5; until then a completed cycle clears the due date.
 */
export type NextDueFn = (
  topic: { recurrenceRule: string | null; recurrenceAnchor: string; nextDueAt: Date | null },
  doneAt: Date,
) => Date | null;

let nextDue: NextDueFn = () => null;
export function setNextDueFn(fn: NextDueFn) {
  nextDue = fn;
}

export async function createEntry(
  tx: Tx,
  actor: Actor,
  topicId: string,
  input: EntryCreate,
): Promise<EntryRow> {
  const topic = await getTopic(tx, topicId);
  const occurredAt = input.occurred_at ?? new Date();
  const [row] = await tx
    .insert(entries)
    .values({
      userId: actor.userId,
      topicId,
      kind: input.kind,
      occurredAt,
      summary: input.summary,
      data: input.data,
      links: input.links,
      completesCycle: input.completes_cycle,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  await logActivity(tx, actor, {
    action: "entry.create",
    targetType: "entry",
    targetId: row.id,
    topicId,
    diff: { kind: row.kind, summary: row.summary },
  });
  if (input.completes_cycle) {
    const lastDoneAt =
      topic.lastDoneAt && topic.lastDoneAt > occurredAt ? topic.lastDoneAt : occurredAt;
    const next = nextDue(topic, occurredAt);
    await tx
      .update(topics)
      .set({ lastDoneAt, nextDueAt: next, updatedAt: new Date() })
      .where(eq(topics.id, topicId));
    await logActivity(tx, actor, {
      action: "topic.cycle_complete",
      targetType: "topic",
      targetId: topicId,
      topicId,
      diff: { last_done_at: lastDoneAt, next_due_at: next },
    });
  }
  return row;
}

export async function deleteEntry(tx: Tx, actor: Actor, id: string): Promise<void> {
  assertId(id, "entry");
  const [row] = await tx.select().from(entries).where(eq(entries.id, id));
  if (!row) throw new NotFoundError("entry");
  await tx.delete(entries).where(eq(entries.id, id));
  await logActivity(tx, actor, {
    action: "entry.delete",
    targetType: "entry",
    targetId: id,
    topicId: row.topicId,
    diff: { summary: row.summary },
  });
}
