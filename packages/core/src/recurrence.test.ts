import { describe, expect, it } from "vitest";
import { RuleError, localDay, nextDueAt, nextDueDay, normalizeRule, parseRule } from "./recurrence";

describe("recurrence", () => {
  it("parses and normalises the supported subset", () => {
    expect(parseRule("RRULE:FREQ=MONTHLY;INTERVAL=6")).toEqual({ freq: "MONTHLY", interval: 6 });
    expect(normalizeRule("freq=yearly;interval=1")).toBe("FREQ=YEARLY");
    expect(() => parseRule("FREQ=HOURLY")).toThrow(RuleError);
    expect(() => parseRule("FREQ=WEEKLY;BYDAY=MO")).toThrow(/not supported/);
    expect(() => parseRule("FREQ=WEEKLY;INTERVAL=0")).toThrow(RuleError);
  });

  it("counts from completion", () => {
    expect(nextDueDay("FREQ=MONTHLY;INTERVAL=6", "completion", "2026-03-15")).toBe("2026-09-15");
    expect(nextDueDay("FREQ=WEEKLY;INTERVAL=2", "completion", "2026-12-28")).toBe("2027-01-11");
    expect(nextDueDay("FREQ=YEARLY", "completion", "2028-02-29")).toBe("2029-02-28");
    expect(nextDueDay("FREQ=MONTHLY", "completion", "2027-01-31")).toBe("2027-02-28");
  });

  it("keeps the calendar for schedule anchors, without month-end drift", () => {
    // Paid early: the next one is still the following 10th.
    expect(nextDueDay("FREQ=MONTHLY", "schedule", "2026-12-08", "2026-12-10")).toBe("2027-01-10");
    // Paid late, two cycles missed: skips to the first date after completion.
    expect(nextDueDay("FREQ=MONTHLY", "schedule", "2027-03-02", "2026-12-31")).toBe("2027-03-31");
    // No previous due date: behaves like completion.
    expect(nextDueDay("FREQ=YEARLY", "schedule", "2026-05-01", null)).toBe("2027-05-01");
  });

  it("uses the user's calendar day, not UTC", () => {
    const lateNight = new Date("2026-06-30T23:30:00-03:00"); // 02:30 UTC on July 1st
    expect(localDay(lateNight, "America/Argentina/Buenos_Aires")).toBe("2026-06-30");
    const next = nextDueAt(
      { recurrenceRule: "FREQ=MONTHLY", recurrenceAnchor: "completion", nextDueAt: null },
      lateNight,
      "America/Argentina/Buenos_Aires",
    );
    expect(next?.toISOString()).toBe("2026-07-30T12:00:00.000Z");
    expect(
      nextDueAt(
        { recurrenceRule: null, recurrenceAnchor: "completion", nextDueAt: null },
        lateNight,
        "UTC",
      ),
    ).toBeNull();
  });
});

describe("zoned times", () => {
  it("finds the instant of a local hour", async () => {
    const { zonedTime, leadFireAt } = await import("./index");
    expect(zonedTime("2026-12-08", 9, "America/Argentina/Buenos_Aires").toISOString()).toBe(
      "2026-12-08T12:00:00.000Z",
    );
    // Across a DST change in Madrid (last Sunday of March).
    expect(zonedTime("2027-03-28", 9, "Europe/Madrid").toISOString()).toBe(
      "2027-03-28T07:00:00.000Z",
    );
    const due = new Date("2026-12-15T12:00:00Z");
    expect(leadFireAt(due, 7, 9, "America/Argentina/Buenos_Aires").toISOString()).toBe(
      "2026-12-08T12:00:00.000Z",
    );
  });

  it("parses notification preferences from forms", async () => {
    const { notifyPrefsSchema } = await import("./index");
    expect(
      notifyPrefsSchema.parse({
        notify_channels: "email",
        default_lead_days: "1, 7 7",
        notify_hour: "9",
      }),
    ).toEqual({ notify_channels: ["email"], default_lead_days: [7, 1], notify_hour: 9 });
  });
});
