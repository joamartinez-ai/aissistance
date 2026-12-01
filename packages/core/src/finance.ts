import { type Payment, cardMatches, paymentOf } from "./payments";
import { localDay } from "./recurrence";

/**
 * Finance dashboard math. Everything here reads data the app already stores:
 * - monthly metrics (`income.*` and `expense.fixed.*` keys, one value per YYYY-MM period),
 * - payment topics (attributes.payment_method / amount, last_done_at, next_due_at),
 * - card topics (tag "tarjeta" or attributes.card_limit), with optional attributes
 *   card_limit, current_amount, statement_amount and closing_at.
 */

export const INCOME_PREFIX = "income.";
export const FIXED_PREFIX = "expense.fixed.";
export const CARD_TAGS = ["tarjeta", "tarjeta-credito", "credit-card"];

type MetricLike = { key: string; period: string; value: number; unit: string };
type TopicLike = {
  id: string;
  title: string;
  areaSlug: string;
  status: string;
  tags: string[];
  attributes: Record<string, unknown>;
  nextDueAt: Date | null;
  lastDoneAt: Date | null;
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** YYYY-MM of a date in the user's timezone. */
export function periodOf(d: Date, tz: string): string {
  return localDay(d, tz).slice(0, 7);
}

/** The period `n` months before (negative) or after a YYYY-MM period. */
export function shiftPeriod(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

function sumByPeriod(metrics: MetricLike[], prefix: string, unit: string) {
  const out = new Map<string, number>();
  for (const m of metrics) {
    if (!m.key.startsWith(prefix) || m.unit !== unit) continue;
    out.set(m.period, (out.get(m.period) ?? 0) + m.value);
  }
  return out;
}

export type MonthPoint = {
  period: string;
  income: number | null;
  fixed: number | null;
  /** True when the value is a projection, not a loaded number. */
  incomeProjected: boolean;
  fixedProjected: boolean;
};

/**
 * Income vs fixed expenses for the last `months` periods ending at `current`. For the current
 * month, a missing income repeats the latest earlier one and missing fixed expenses use
 * `projectedFixed` (the sum of the payment topics), both marked as projected.
 */
export function monthlyComparison(
  metrics: MetricLike[],
  opts: { current: string; months?: number; unit?: string; projectedFixed?: number | null },
): MonthPoint[] {
  const unit = opts.unit ?? "ARS";
  const income = sumByPeriod(metrics, INCOME_PREFIX, unit);
  const fixed = sumByPeriod(metrics, FIXED_PREFIX, unit);
  const months = opts.months ?? 6;
  const out: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const period = shiftPeriod(opts.current, -i);
    const p: MonthPoint = {
      period,
      income: income.get(period) ?? null,
      fixed: fixed.get(period) ?? null,
      incomeProjected: false,
      fixedProjected: false,
    };
    if (period === opts.current) {
      if (p.income === null) {
        const earlier = [...income.keys()].filter((k) => k < period).sort();
        const last = earlier[earlier.length - 1];
        if (last) {
          p.income = income.get(last) ?? null;
          p.incomeProjected = true;
        }
      }
      if (p.fixed === null && opts.projectedFixed) {
        p.fixed = opts.projectedFixed;
        p.fixedProjected = true;
      }
    }
    out.push(p);
  }
  return out;
}

export function isCardTopic(t: TopicLike): boolean {
  return t.tags.some((x) => CARD_TAGS.includes(x)) || num(t.attributes.card_limit) !== null;
}

export type FixedItem = {
  topic: TopicLike;
  payment: Payment | null;
  amount: number | null;
  paid: boolean;
};

/**
 * This month's fixed expenses: recurring payment topics (not cards). A topic counts as paid
 * when it was done this month, and as pending when it is still due before the month ends.
 */
export function fixedExpenses(topics: TopicLike[], now: Date, tz: string) {
  const period = periodOf(now, tz);
  const items: FixedItem[] = [];
  for (const t of topics) {
    if (t.status !== "active" || isCardTopic(t)) continue;
    const payment = paymentOf(t);
    if (!payment && t.areaSlug !== "finance") continue;
    const paid = Boolean(t.lastDoneAt && periodOf(t.lastDoneAt, tz) === period);
    const dueThisMonth = Boolean(t.nextDueAt && periodOf(t.nextDueAt, tz) <= period);
    if (!paid && !dueThisMonth) continue;
    items.push({ topic: t, payment, amount: payment?.amount ?? null, paid });
  }
  const sum = (xs: FixedItem[]) => xs.reduce((a, x) => a + (x.amount ?? 0), 0);
  const paid = items.filter((x) => x.paid);
  const pending = items.filter((x) => !x.paid);
  return {
    items,
    paid: sum(paid),
    pending: sum(pending),
    total: sum(items),
    missing: items.filter((x) => x.amount === null).length,
  };
}

export type CardSummary = {
  topic: TopicLike;
  limit: number | null;
  /** Spent so far in the open statement. */
  current: number | null;
  /** The last closed statement, due on next_due_at. */
  statement: number | null;
  closingAt: Date | null;
  dueAt: Date | null;
  /** current / limit, as a fraction. */
  usage: number | null;
  /** Monthly charges set to this card (payment_method card). */
  charges: TopicLike[];
  chargesTotal: number;
};

export function cardSummaries(topics: TopicLike[]): CardSummary[] {
  const charges = topics.filter((t) => t.status === "active" && paymentOf(t)?.method === "card");
  return topics
    .filter((t) => t.status === "active" && isCardTopic(t))
    .map((t) => {
      const mine = charges.filter((c) => {
        const card = paymentOf(c)?.card;
        return c.id !== t.id && card && cardMatches(t.title, card);
      });
      const limit = num(t.attributes.card_limit);
      const current = num(t.attributes.current_amount);
      const closing = typeof t.attributes.closing_at === "string" ? t.attributes.closing_at : null;
      const closingAt = closing && !Number.isNaN(Date.parse(closing)) ? new Date(closing) : null;
      return {
        topic: t,
        limit,
        current,
        statement: num(t.attributes.statement_amount),
        closingAt,
        dueAt: t.nextDueAt,
        usage: limit && current !== null ? current / limit : null,
        charges: mine,
        chargesTotal: mine.reduce((a, c) => a + (paymentOf(c)?.amount ?? 0), 0),
      };
    });
}

export type AlertLevel = "critical" | "warning" | "info";
export type FinanceAlert = {
  level: AlertLevel;
  kind: string;
  topicId?: string;
  params: Record<string, string | number>;
};

const DAY = 86_400_000;

/** Things to look at, most urgent first. */
export function financeAlerts(
  input: { cards: CardSummary[]; fixed: FixedItem[] },
  now: Date,
  tz: string,
): FinanceAlert[] {
  const today = localDay(now, tz);
  const days = (d: Date) => Math.round((Date.parse(localDay(d, tz)) - Date.parse(today)) / DAY);
  const out: FinanceAlert[] = [];
  for (const c of input.cards) {
    if (c.dueAt) {
      const n = days(c.dueAt);
      if (n >= 0 && n <= 7) {
        out.push({
          level: n <= 2 ? "critical" : "warning",
          kind: "card_due",
          topicId: c.topic.id,
          params: { card: c.topic.title, days: n, amount: c.statement ?? -1 },
        });
      }
    }
    if (c.usage !== null && c.usage >= 0.8) {
      out.push({
        level: c.usage >= 1 ? "critical" : "warning",
        kind: "card_usage",
        topicId: c.topic.id,
        params: { card: c.topic.title, pct: Math.round(c.usage * 100) },
      });
    }
  }
  for (const f of input.fixed) {
    if (f.paid || !f.topic.nextDueAt) continue;
    const automatic = f.payment && f.payment.method !== "manual";
    const n = days(f.topic.nextDueAt);
    if (automatic) {
      if (n < 0)
        out.push({
          level: "info",
          kind: "to_confirm",
          topicId: f.topic.id,
          params: { title: f.topic.title },
        });
      continue;
    }
    if (n < 0) {
      out.push({
        level: "critical",
        kind: "overdue",
        topicId: f.topic.id,
        params: { title: f.topic.title, days: -n },
      });
    } else if (n <= 7) {
      out.push({
        level: "warning",
        kind: "due_soon",
        topicId: f.topic.id,
        params: { title: f.topic.title, days: n },
      });
    }
  }
  const missing = input.fixed.filter((f) => f.amount === null).map((f) => f.topic.title);
  if (missing.length) {
    out.push({ level: "info", kind: "missing_amounts", params: { titles: missing.join(", ") } });
  }
  const rank: Record<AlertLevel, number> = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
