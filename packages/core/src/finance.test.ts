import { describe, expect, it } from "vitest";
import {
  cardSummaries,
  financeAlerts,
  fixedExpenses,
  monthlyComparison,
  periodOf,
  shiftPeriod,
} from "./finance";

const tz = "America/Argentina/Buenos_Aires";
const now = new Date("2026-12-01T15:00:00Z");
const day = 86_400_000;
const at = (n: number) => new Date(now.getTime() + n * day);
const topic = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: id,
  areaSlug: "home",
  status: "active",
  tags: [] as string[],
  attributes: {} as Record<string, unknown>,
  nextDueAt: null as Date | null,
  lastDoneAt: null as Date | null,
  ...over,
});

describe("periods", () => {
  it("uses the user's timezone and shifts across years", () => {
    expect(periodOf(new Date("2026-12-01T02:00:00Z"), tz)).toBe("2026-11");
    expect(shiftPeriod("2026-01", -2)).toBe("2025-11");
  });
});

describe("monthlyComparison", () => {
  const metrics = [
    { key: "income.salary", period: "2026-10", value: 100, unit: "ARS" },
    { key: "income.other", period: "2026-10", value: 20, unit: "ARS" },
    { key: "income.salary", period: "2026-11", value: 130, unit: "ARS" },
    { key: "expense.fixed.rent", period: "2026-11", value: 80, unit: "ARS" },
    { key: "expense.fixed.rent", period: "2026-11", value: 5, unit: "USD" },
    { key: "spend.total", period: "2026-11", value: 999, unit: "ARS" },
  ];

  it("sums income and fixed expenses per month", () => {
    const pts = monthlyComparison(metrics, { current: "2026-12", months: 3, projectedFixed: 90 });
    expect(pts.map((p) => p.period)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(pts[0]).toMatchObject({ income: 120, fixed: null });
    expect(pts[1]).toMatchObject({ income: 130, fixed: 80, incomeProjected: false });
  });

  it("projects the current month", () => {
    const [, , dec] = monthlyComparison(metrics, {
      current: "2026-12",
      months: 3,
      projectedFixed: 90,
    });
    expect(dec).toMatchObject({
      income: 130,
      incomeProjected: true,
      fixed: 90,
      fixedProjected: true,
    });
  });
});

describe("fixedExpenses", () => {
  it("splits this month's payments into paid and pending, skipping cards", () => {
    const f = fixedExpenses(
      [
        topic("rent", { attributes: { payment_method: "manual", amount: 100 }, nextDueAt: at(5) }),
        topic("gas", {
          attributes: { payment_method: "scheduled", amount: 30 },
          lastDoneAt: at(-0.1),
          nextDueAt: at(40),
        }),
        topic("fees", { attributes: { payment_method: "manual" }, nextDueAt: at(10) }),
        topic("later", { attributes: { payment_method: "manual", amount: 7 }, nextDueAt: at(45) }),
        topic("visa", { areaSlug: "finance", tags: ["tarjeta"], nextDueAt: at(3) }),
        topic("doctor", { areaSlug: "health", nextDueAt: at(2) }),
      ],
      now,
      tz,
    );
    expect(f.items.map((x) => x.topic.id)).toEqual(["rent", "gas", "fees"]);
    expect(f).toMatchObject({ paid: 30, pending: 100, total: 130, missing: 1 });
  });
});

describe("cards and alerts", () => {
  const visa = topic("Visa BBVA", {
    areaSlug: "finance",
    tags: ["tarjeta"],
    nextDueAt: at(1),
    attributes: {
      card_limit: 1000,
      current_amount: 850,
      statement_amount: 400,
      closing_at: "2026-12-23",
    },
  });
  const netflix = topic("Netflix", {
    attributes: { payment_method: "card", payment_card: "Visa", amount: 10 },
  });

  it("summarises each card with its usage and charges", () => {
    const [c] = cardSummaries([visa, netflix]);
    expect(c).toMatchObject({
      limit: 1000,
      current: 850,
      statement: 400,
      usage: 0.85,
      chargesTotal: 10,
    });
    expect(c?.charges.map((x) => x.id)).toEqual(["Netflix"]);
    expect(c?.closingAt?.toISOString().slice(0, 10)).toBe("2026-12-23");
  });

  it("orders alerts by urgency", () => {
    const cards = cardSummaries([visa]);
    const fixed = fixedExpenses(
      [
        topic("rent", { attributes: { payment_method: "manual", amount: 1 }, nextDueAt: at(-2) }),
        topic("fees", { attributes: { payment_method: "manual" }, nextDueAt: at(5) }),
        topic("water", {
          attributes: { payment_method: "auto_debit", amount: 1 },
          nextDueAt: at(-1),
        }),
      ],
      now,
      tz,
    ).items;
    const alerts = financeAlerts({ cards, fixed }, now, tz);
    expect(alerts.map((a) => `${a.level}:${a.kind}`)).toEqual([
      "critical:card_due",
      "critical:overdue",
      "warning:card_usage",
      "warning:due_soon",
      "info:to_confirm",
      "info:missing_amounts",
    ]);
  });
});
