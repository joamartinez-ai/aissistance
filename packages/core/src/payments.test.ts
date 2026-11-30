import { describe, expect, it } from "vitest";
import {
  cardCharges,
  cardMatches,
  homeBoard,
  isAutomatic,
  paymentOf,
  weeklyLoad,
} from "./payments";

const now = new Date("2026-12-01T12:00:00Z");
const day = 86_400_000;
const topic = (
  id: string,
  over: Partial<{
    areaSlug: string;
    status: string;
    nextDueAt: Date | null;
    attributes: Record<string, unknown>;
    tags: string[];
  }> = {},
) => ({
  id,
  areaSlug: "home",
  status: "active",
  nextDueAt: null as Date | null,
  attributes: {} as Record<string, unknown>,
  tags: [] as string[],
  ...over,
});

describe("paymentOf", () => {
  it("reads the method, card and amount from attributes", () => {
    expect(
      paymentOf({
        attributes: { payment_method: "card", payment_card: " Visa ", amount: "1500.5" },
      }),
    ).toEqual({ method: "card", card: "Visa", amount: 1500.5, currency: "ARS" });
  });

  it("falls back to tags for automatic debits", () => {
    expect(paymentOf({ attributes: {}, tags: ["servicios", "debito-automatico"] })?.method).toBe(
      "auto_debit",
    );
  });

  it("ignores unknown methods and non-payments", () => {
    expect(paymentOf({ attributes: { payment_method: "magic" } })).toBeNull();
    expect(paymentOf({ attributes: {} })).toBeNull();
  });

  it("knows which methods are automatic", () => {
    expect(isAutomatic({ attributes: { payment_method: "scheduled" } })).toBe(true);
    expect(isAutomatic({ attributes: { payment_method: "manual" } })).toBe(false);
  });
});

describe("homeBoard", () => {
  const rent = topic("rent", {
    nextDueAt: new Date(now.getTime() + 2 * day),
    attributes: { payment_method: "manual" },
  });
  const gas = topic("gas", {
    nextDueAt: new Date(now.getTime() + 3 * day),
    attributes: { payment_method: "scheduled" },
  });
  const water = topic("water", {
    nextDueAt: new Date(now.getTime() - 1 * day),
    tags: ["debito-automatico"],
  });
  const card = topic("visa", { areaSlug: "finance", nextDueAt: new Date(now.getTime() + 5 * day) });
  const doctor = topic("doc", { areaSlug: "health", nextDueAt: new Date(now.getTime() + 1 * day) });
  const vtv = topic("vtv", { areaSlug: "vehicles", nextDueAt: new Date(now.getTime() - 2 * day) });
  const far = topic("far", { nextDueAt: new Date(now.getTime() + 60 * day) });

  it("splits upcoming topics into sections", () => {
    const b = homeBoard([rent, gas, water, card, doctor, vtv, far], now);
    expect(b.sections.payments.map((t) => t.id)).toEqual(["rent", "visa"]);
    expect(b.sections.automatic.map((t) => t.id)).toEqual(["gas"]);
    expect(b.sections.health.map((t) => t.id)).toEqual(["doc"]);
    expect(b.sections.other).toEqual([]);
  });

  it("never marks automatic payments as overdue", () => {
    const b = homeBoard([rent, gas, water, vtv], now);
    expect(b.overdue.map((t) => t.id)).toEqual(["vtv"]);
    expect(b.toConfirm.map((t) => t.id)).toEqual(["water"]);
  });
});

describe("cards", () => {
  it("groups charges by card", () => {
    const g = cardCharges([
      topic("a", { attributes: { payment_method: "card", payment_card: "Visa" } }),
      topic("b", { attributes: { payment_method: "card" } }),
      topic("c", {
        attributes: { payment_method: "card", payment_card: "Visa" },
        status: "archived",
      }),
    ]);
    expect(g.get("Visa")?.map((t) => t.id)).toEqual(["a"]);
    expect(g.get("")?.map((t) => t.id)).toEqual(["b"]);
  });

  it("matches card topics loosely", () => {
    expect(cardMatches("Visa BBVA", "visa")).toBe(true);
    expect(cardMatches("Mastercard", "Visa")).toBe(false);
    expect(cardMatches("Visa", "")).toBe(false);
  });
});

describe("weeklyLoad", () => {
  it("counts items per week split by who acts", () => {
    const w = weeklyLoad(
      [
        { dueAt: new Date(now.getTime() + day), automatic: false },
        { dueAt: new Date(now.getTime() + 2 * day), automatic: true },
        { dueAt: new Date(now.getTime() + 8 * day), automatic: false },
        { dueAt: new Date(now.getTime() + 90 * day), automatic: false },
      ],
      now,
    );
    expect(w).toHaveLength(5);
    expect(w[0]).toMatchObject({ manual: 1, automatic: 1 });
    expect(w[1]).toMatchObject({ manual: 1, automatic: 0 });
  });
});
