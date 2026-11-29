import { describe, expect, it } from "vitest";
import { dashboardBuckets, sortByUrgency, urgency } from "./dashboard";

const now = new Date("2026-11-29T12:00:00Z");
const day = 86_400_000;
const t = (id: string, offsetDays: number | null, status = "active") => ({
  id,
  status,
  nextDueAt: offsetDays === null ? null : new Date(now.getTime() + offsetDays * day),
});

describe("urgency", () => {
  it("classifies by due date", () => {
    expect(urgency(t("a", -1), now)).toBe("overdue");
    expect(urgency(t("b", 10), now)).toBe("due_soon");
    expect(urgency(t("c", 90), now)).toBe("later");
    expect(urgency(t("d", null), now)).toBe("none");
  });
  it("ignores topics that are not active", () => {
    expect(urgency(t("a", -5, "paused"), now)).toBe("none");
  });
});

describe("sortByUrgency and buckets", () => {
  it("puts overdue first and undated last", () => {
    const items = [t("later", 60), t("none", null), t("soon", 5), t("over", -3), t("over2", -10)];
    expect(sortByUrgency(items, now).map((i) => i.id)).toEqual([
      "over2",
      "over",
      "soon",
      "later",
      "none",
    ]);
    const b = dashboardBuckets(items, now);
    expect(b.overdue.map((i) => i.id)).toEqual(["over2", "over"]);
    expect(b.dueSoon.map((i) => i.id)).toEqual(["soon"]);
  });
});
