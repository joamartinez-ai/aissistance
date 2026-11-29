import { desc, eq } from "drizzle-orm";
import type { Tx } from "../db/client";
import { activityLog } from "../db/schema";
import type { Actor } from "./actor";

export type LogInput = {
  action: string;
  targetType: string;
  targetId?: string | null;
  topicId?: string | null;
  diff?: Record<string, unknown>;
};

export async function logActivity(tx: Tx, actor: Actor, input: LogInput) {
  await tx.insert(activityLog).values({
    userId: actor.userId,
    actorType: actor.type,
    actorTokenId: actor.tokenId ?? null,
    actorLabel: actor.label,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    topicId: input.topicId ?? null,
    diff: input.diff ?? {},
    reason: actor.reason ?? null,
    sourceUrl: actor.sourceUrl ?? null,
  });
}

export function listTopicActivity(tx: Tx, topicId: string, limit = 100) {
  return tx
    .select()
    .from(activityLog)
    .where(eq(activityLog.topicId, topicId))
    .orderBy(desc(activityLog.createdAt))
    .limit(limit);
}

export function listRecentActivity(tx: Tx, limit = 50) {
  return tx.select().from(activityLog).orderBy(desc(activityLog.createdAt)).limit(limit);
}

/** Field-level diff between a row and a patch: { field: [before, after] } for changed fields. */
export function diffOf(
  before: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const a = before[k];
    const same =
      a instanceof Date && v instanceof Date
        ? a.getTime() === v.getTime()
        : JSON.stringify(a) === JSON.stringify(v);
    if (!same) out[k] = [a ?? null, v];
  }
  return out;
}
