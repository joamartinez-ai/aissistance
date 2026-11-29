import type { TaskCreate, TaskUpdate } from "@aissistance/core";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { tasks } from "../db/schema";
import { diffOf, logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";
import { getTopic } from "./topics";

export type TaskRow = typeof tasks.$inferSelect;

export function listTasks(tx: Tx, topicId: string) {
  return tx
    .select()
    .from(tasks)
    .where(eq(tasks.topicId, topicId))
    .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt));
}

/** Open tasks with a due date, across topics (home dashboard). */
export function listOpenDatedTasks(tx: Tx) {
  return tx
    .select()
    .from(tasks)
    .where(and(inArray(tasks.status, ["todo", "in_progress", "waiting"]), isNotNull(tasks.dueAt)))
    .orderBy(asc(tasks.dueAt));
}

export async function getTask(tx: Tx, id: string): Promise<TaskRow> {
  assertId(id, "task");
  const [row] = await tx.select().from(tasks).where(eq(tasks.id, id));
  if (!row) throw new NotFoundError("task");
  return row;
}

export async function createTask(
  tx: Tx,
  actor: Actor,
  topicId: string,
  input: TaskCreate,
): Promise<TaskRow> {
  await getTopic(tx, topicId);
  const [max] = await tx
    .select({ n: sql<number>`coalesce(max(${tasks.sortOrder}), 0)::int` })
    .from(tasks)
    .where(eq(tasks.topicId, topicId));
  const [row] = await tx
    .insert(tasks)
    .values({
      userId: actor.userId,
      topicId,
      title: input.title,
      status: input.status,
      dueAt: input.due_at ?? null,
      assignee: input.assignee,
      sortOrder: (max?.n ?? 0) + 1,
      completedAt: input.status === "done" ? new Date() : null,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  await logActivity(tx, actor, {
    action: "task.create",
    targetType: "task",
    targetId: row.id,
    topicId,
    diff: { title: row.title },
  });
  return row;
}

export async function updateTask(
  tx: Tx,
  actor: Actor,
  id: string,
  patch: TaskUpdate,
): Promise<TaskRow> {
  const before = await getTask(tx, id);
  const values: Partial<typeof tasks.$inferInsert> = {
    title: patch.title,
    status: patch.status,
    dueAt: patch.due_at,
    assignee: patch.assignee,
    sortOrder: patch.sort_order,
  };
  if (patch.status && patch.status !== before.status) {
    values.completedAt = patch.status === "done" ? new Date() : null;
  }
  const { completedAt: _ignored, ...diff } = diffOf(
    before as unknown as Record<string, unknown>,
    values,
  );
  if (Object.keys(diff).length === 0) return before;
  const [row] = await tx
    .update(tasks)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(tasks.id, id))
    .returning();
  if (!row) throw new NotFoundError("task");
  await logActivity(tx, actor, {
    action: patch.status === "done" ? "task.complete" : "task.update",
    targetType: "task",
    targetId: id,
    topicId: before.topicId,
    diff: { title: before.title, ...diff },
  });
  return row;
}

export async function deleteTask(tx: Tx, actor: Actor, id: string): Promise<void> {
  const before = await getTask(tx, id);
  await tx.delete(tasks).where(eq(tasks.id, id));
  await logActivity(tx, actor, {
    action: "task.delete",
    targetType: "task",
    targetId: id,
    topicId: before.topicId,
    diff: { title: before.title },
  });
}
