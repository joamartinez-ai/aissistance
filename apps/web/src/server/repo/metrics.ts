import type { MetricPut } from "@aissistance/core";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { metrics } from "../db/schema";
import { logActivity } from "./activity";
import type { Actor } from "./actor";
import { getTopic } from "./topics";

export type MetricRow = typeof metrics.$inferSelect;

/** Creates or replaces each metric for its key and period. */
export async function putMetrics(tx: Tx, actor: Actor, items: MetricPut[]): Promise<MetricRow[]> {
  const out: MetricRow[] = [];
  for (const m of items) {
    if (m.topic_id) await getTopic(tx, m.topic_id);
    const values = {
      label: m.label,
      value: m.value,
      unit: m.unit,
      breakdown: [...m.breakdown].sort((a, b) => b.value - a.value),
      note: m.note ?? null,
      topicId: m.topic_id ?? null,
      writtenByTokenId: actor.tokenId ?? null,
    };
    const [row] = await tx
      .insert(metrics)
      .values({ ...values, userId: actor.userId, key: m.key, period: m.period })
      .onConflictDoUpdate({
        target: [metrics.userId, metrics.key, metrics.period],
        set: { ...values, updatedAt: new Date() },
      })
      .returning();
    if (!row) throw new Error("write failed");
    out.push(row);
  }
  const topicIds = [...new Set(items.flatMap((m) => (m.topic_id ? [m.topic_id] : [])))];
  await logActivity(tx, actor, {
    action: "metric.put",
    targetType: "metric",
    targetId: out[0]?.id ?? null,
    topicId: topicIds.length === 1 ? (topicIds[0] ?? null) : null,
    diff: {
      title: [...new Set(items.map((m) => `${m.label} ${m.period}`))].slice(0, 5).join(", "),
      count: items.length,
    },
  });
  return out;
}

export function listMetrics(tx: Tx, opts: { keys?: string[]; topicId?: string } = {}) {
  const where = [
    opts.keys?.length ? inArray(metrics.key, opts.keys) : undefined,
    opts.topicId ? eq(metrics.topicId, opts.topicId) : undefined,
  ].filter(Boolean);
  return tx
    .select()
    .from(metrics)
    .where(where.length ? and(...where) : undefined)
    .orderBy(metrics.key, desc(metrics.period))
    .limit(500);
}

export type MetricSeries = {
  key: string;
  label: string;
  unit: string;
  points: MetricRow[]; // newest first
};

/** Latest periods per metric key, newest first, for dashboard cards. */
export async function metricSeries(tx: Tx, perKey = 6): Promise<MetricSeries[]> {
  const rows = await tx
    .select()
    .from(metrics)
    .where(
      sql`${metrics.id} in (select id from (select id, row_number() over (partition by key order by period desc) as n from metrics) r where r.n <= ${perKey})`,
    )
    .orderBy(metrics.key, desc(metrics.period));
  const byKey = new Map<string, MetricSeries>();
  for (const r of rows) {
    const s = byKey.get(r.key) ?? { key: r.key, label: r.label, unit: r.unit, points: [] };
    s.points.push(r);
    byKey.set(r.key, s);
  }
  return [...byKey.values()];
}
