export type DueItem = {
  id: string;
  nextDueAt: Date | null;
  status: string;
};

export type Urgency = "overdue" | "due_soon" | "later" | "none";

export const DUE_SOON_DAYS = 30;

/** How urgent a topic is relative to now. Only active topics can be overdue or due soon. */
export function urgency(item: DueItem, now: Date = new Date()): Urgency {
  if (item.status !== "active" || !item.nextDueAt) return "none";
  const ms = item.nextDueAt.getTime() - now.getTime();
  if (ms < 0) return "overdue";
  if (ms <= DUE_SOON_DAYS * 86_400_000) return "due_soon";
  return "later";
}

/** Sorts by urgency: overdue first (oldest first), then by due date, then undated. */
export function sortByUrgency<T extends DueItem>(items: T[], now: Date = new Date()): T[] {
  const rank: Record<Urgency, number> = { overdue: 0, due_soon: 1, later: 2, none: 3 };
  return [...items].sort((a, b) => {
    const r = rank[urgency(a, now)] - rank[urgency(b, now)];
    if (r !== 0) return r;
    const da = a.nextDueAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const db = b.nextDueAt?.getTime() ?? Number.POSITIVE_INFINITY;
    return da - db;
  });
}

/** Splits topics into the home dashboard buckets. */
export function dashboardBuckets<T extends DueItem>(items: T[], now: Date = new Date()) {
  const sorted = sortByUrgency(items, now);
  return {
    overdue: sorted.filter((t) => urgency(t, now) === "overdue"),
    dueSoon: sorted.filter((t) => urgency(t, now) === "due_soon"),
  };
}
