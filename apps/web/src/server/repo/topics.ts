import {
  type AreaSlug,
  type TopicCreate,
  type TopicUpdate,
  normalizeRule,
} from "@aissistance/core";
import { getPlaybook } from "@aissistance/playbooks";
import { and, arrayContains, asc, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { areas, reminders, topics } from "../db/schema";
import { diffOf, logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";

export type TopicRow = typeof topics.$inferSelect & { areaSlug: string };

const withArea = {
  id: topics.id,
  userId: topics.userId,
  areaId: topics.areaId,
  title: topics.title,
  notes: topics.notes,
  status: topics.status,
  tags: topics.tags,
  recurrenceRule: topics.recurrenceRule,
  recurrenceAnchor: topics.recurrenceAnchor,
  nextDueAt: topics.nextDueAt,
  lastDoneAt: topics.lastDoneAt,
  playbookSlug: topics.playbookSlug,
  attributes: topics.attributes,
  createdAt: topics.createdAt,
  updatedAt: topics.updatedAt,
  areaSlug: areas.slug,
};

export type TopicFilter = {
  area?: AreaSlug;
  status?: string;
  tag?: string;
  q?: string;
  includeArchived?: boolean;
};

export async function listTopics(tx: Tx, f: TopicFilter = {}): Promise<TopicRow[]> {
  const conds = [];
  if (f.area) conds.push(eq(areas.slug, f.area));
  if (f.status) conds.push(eq(topics.status, f.status));
  else if (!f.includeArchived) conds.push(ne(topics.status, "archived"));
  if (f.tag) conds.push(arrayContains(topics.tags, [f.tag.toLowerCase()]));
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, "\\$&")}%`;
    conds.push(
      or(ilike(topics.title, like), sql`array_to_string(${topics.tags}, ' ') ilike ${like}`),
    );
  }
  return tx
    .select(withArea)
    .from(topics)
    .innerJoin(areas, eq(areas.id, topics.areaId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(topics.nextDueAt), desc(topics.updatedAt));
}

export async function getTopic(tx: Tx, id: string): Promise<TopicRow> {
  assertId(id, "topic");
  const [row] = await tx
    .select(withArea)
    .from(topics)
    .innerJoin(areas, eq(areas.id, topics.areaId))
    .where(eq(topics.id, id));
  if (!row) throw new NotFoundError("topic");
  return row;
}

async function areaId(tx: Tx, slug: AreaSlug): Promise<string> {
  const [a] = await tx.select({ id: areas.id }).from(areas).where(eq(areas.slug, slug));
  if (!a) throw new NotFoundError("area");
  return a.id;
}

export async function createTopic(tx: Tx, actor: Actor, input: TopicCreate): Promise<TopicRow> {
  // A playbook brings its suggested cycle and reminders unless the caller set them.
  const playbook = getPlaybook(input.playbook_slug);
  const rule =
    input.recurrence_rule ?? (playbook?.recurrence ? normalizeRule(playbook.recurrence) : null);
  const anchor =
    input.recurrence_rule === undefined && playbook?.recurrence
      ? playbook.recurrence_anchor
      : input.recurrence_anchor;
  const [row] = await tx
    .insert(topics)
    .values({
      userId: actor.userId,
      areaId: await areaId(tx, input.area),
      title: input.title,
      notes: input.notes ?? null,
      status: input.status,
      tags: input.tags,
      nextDueAt: input.next_due_at ?? null,
      recurrenceRule: rule,
      recurrenceAnchor: anchor,
      playbookSlug: input.playbook_slug ?? null,
      attributes: Object.fromEntries(
        Object.entries(input.attributes).filter(([, v]) => v !== null),
      ),
    })
    .returning({ id: topics.id });
  if (!row) throw new Error("insert failed");
  await logActivity(tx, actor, {
    action: "topic.create",
    targetType: "topic",
    targetId: row.id,
    topicId: row.id,
    diff: { title: input.title, area: input.area },
  });
  if (playbook?.reminder_lead_days?.length) {
    await tx.insert(reminders).values(
      playbook.reminder_lead_days.map((leadDays) => ({
        userId: actor.userId,
        topicId: row.id,
        leadDays,
      })),
    );
  }
  return getTopic(tx, row.id);
}

export async function updateTopic(
  tx: Tx,
  actor: Actor,
  id: string,
  patch: TopicUpdate,
): Promise<TopicRow> {
  const before = await getTopic(tx, id);
  const values: Partial<typeof topics.$inferInsert> = {
    title: patch.title,
    notes: patch.notes,
    status: patch.status,
    tags: patch.tags,
    nextDueAt: patch.next_due_at,
    lastDoneAt: patch.last_done_at,
    recurrenceRule: patch.recurrence_rule,
    recurrenceAnchor: patch.recurrence_anchor,
    playbookSlug: patch.playbook_slug,
    // Attributes merge: a key set to null is removed, other keys are kept.
    attributes: patch.attributes
      ? Object.fromEntries(
          Object.entries({ ...before.attributes, ...patch.attributes }).filter(
            ([, v]) => v !== null,
          ),
        )
      : undefined,
  };
  if (patch.area && patch.area !== before.areaSlug) values.areaId = await areaId(tx, patch.area);
  const diff = diffOf(before as unknown as Record<string, unknown>, values);
  if (Object.keys(diff).length === 0) return before;
  await tx
    .update(topics)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(topics.id, id));
  await logActivity(tx, actor, {
    action: "topic.update",
    targetType: "topic",
    targetId: id,
    topicId: id,
    diff,
  });
  return getTopic(tx, id);
}

export async function deleteTopic(tx: Tx, actor: Actor, id: string): Promise<void> {
  const before = await getTopic(tx, id);
  await tx.delete(topics).where(eq(topics.id, id));
  await logActivity(tx, actor, {
    action: "topic.delete",
    targetType: "topic",
    targetId: id,
    diff: { title: before.title },
  });
}

/** Distinct tags across the user's topics, for filters. */
export async function listTags(tx: Tx): Promise<string[]> {
  const rows = await tx.execute<{ tag: string }>(
    sql`select distinct unnest(tags) as tag from topics order by 1`,
  );
  return rows.map((r) => r.tag);
}
