import { urgency } from "./dashboard";

/**
 * How a recurring payment gets paid. Stored in a topic's `attributes.payment_method`, so agents
 * can set it through the API without a schema change.
 *
 * - `manual`: the user pays it by hand (rent, building fees, a card statement).
 * - `auto_debit`: debited automatically from an account (débito automático).
 * - `scheduled`: a payment scheduled ahead in an app, such as Mercado Pago or Mercado Libre.
 * - `card`: charged to a credit card; `attributes.payment_card` names the card ("Visa").
 */
export const PAYMENT_METHODS = ["manual", "auto_debit", "scheduled", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const AUTOMATIC_METHODS: readonly PaymentMethod[] = ["auto_debit", "scheduled", "card"];

/** Tags that older data or agents use to say a payment is automatic. */
const AUTO_DEBIT_TAGS = ["debito-automatico", "debito", "pago-automatico", "auto-debit"];
const SCHEDULED_TAGS = ["pago-agendado", "agendado"];

type WithPayment = { attributes: Record<string, unknown>; tags?: string[] };

export type Payment = {
  method: PaymentMethod;
  /** The card it is charged to, for `card`. */
  card: string | null;
  /** Optional expected amount, from `attributes.amount`. */
  amount: number | null;
  currency: string;
};

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The topic's payment details, or null when it is not a payment. */
export function paymentOf(t: WithPayment): Payment | null {
  const raw = str(t.attributes.payment_method);
  let method = (PAYMENT_METHODS as readonly string[]).includes(raw ?? "")
    ? (raw as PaymentMethod)
    : null;
  if (!method && t.tags?.some((x) => AUTO_DEBIT_TAGS.includes(x))) method = "auto_debit";
  if (!method && t.tags?.some((x) => SCHEDULED_TAGS.includes(x))) method = "scheduled";
  if (!method) return null;
  const amount = Number(t.attributes.amount);
  return {
    method,
    card: method === "card" ? str(t.attributes.payment_card) : null,
    amount: t.attributes.amount != null && Number.isFinite(amount) ? amount : null,
    currency: str(t.attributes.currency)?.toUpperCase() ?? "ARS",
  };
}

export function isAutomatic(t: WithPayment): boolean {
  const p = paymentOf(t);
  return Boolean(p && AUTOMATIC_METHODS.includes(p.method));
}

/** Sections of the home dashboard, in display order. */
export const HOME_SECTIONS = ["payments", "automatic", "health", "other"] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

type HomeItem = WithPayment & {
  id: string;
  areaSlug: string;
  status: string;
  nextDueAt: Date | null;
};

/** Which section a topic belongs to. Finance topics with no payment method count as payments. */
export function homeSection(t: HomeItem): HomeSection {
  const p = paymentOf(t);
  if (p) return AUTOMATIC_METHODS.includes(p.method) ? "automatic" : "payments";
  if (t.areaSlug === "finance") return "payments";
  if (t.areaSlug === "health") return "health";
  return "other";
}

/**
 * The home dashboard: what is overdue, and what is due in the next 30 days split by section.
 * Automatic payments are never "overdue": once their date passes they wait for a confirmation
 * in their own section (`toConfirm`) instead of showing up in red.
 */
export function homeBoard<T extends HomeItem>(items: T[], now: Date = new Date()) {
  const sorted = [...items].sort(
    (a, b) =>
      (a.nextDueAt?.getTime() ?? Number.POSITIVE_INFINITY) -
      (b.nextDueAt?.getTime() ?? Number.POSITIVE_INFINITY),
  );
  const overdue: T[] = [];
  const toConfirm: T[] = [];
  const sections: Record<HomeSection, T[]> = { payments: [], automatic: [], health: [], other: [] };
  for (const t of sorted) {
    const u = urgency(t, now);
    const section = homeSection(t);
    if (u === "overdue") {
      if (section === "automatic") toConfirm.push(t);
      else overdue.push(t);
    } else if (u === "due_soon") {
      sections[section].push(t);
    }
  }
  return { overdue, toConfirm, sections };
}

/** Topics charged to a card, grouped by card name. Unnamed cards group under "". */
export function cardCharges<T extends HomeItem>(items: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const t of items) {
    if (t.status !== "active") continue;
    const p = paymentOf(t);
    if (p?.method !== "card") continue;
    const key = p.card ?? "";
    out.set(key, [...(out.get(key) ?? []), t]);
  }
  return out;
}

/** True when a card topic ("Visa BBVA") is the card a charge names ("Visa"). */
export function cardMatches(cardTopicTitle: string, card: string): boolean {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .trim();
  const title = norm(cardTopicTitle);
  const name = norm(card);
  return name.length > 0 && (title.includes(name) || name.includes(title));
}

/**
 * Week buckets starting on `now`'s UTC date: how many items fall in each, split by who acts.
 * Callers pass the user's local day as a UTC date so weeks start on their "today".
 */
export function weeklyLoad(
  items: { dueAt: Date; automatic: boolean }[],
  now: Date = new Date(),
  weeks = 5,
): { start: Date; manual: number; automatic: number }[] {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const out = Array.from({ length: weeks }, (_, i) => ({
    start: new Date(start.getTime() + i * 7 * 86_400_000),
    manual: 0,
    automatic: 0,
  }));
  for (const it of items) {
    const i = Math.floor((it.dueAt.getTime() - start.getTime()) / (7 * 86_400_000));
    const bucket = out[i];
    if (!bucket) continue;
    if (it.automatic) bucket.automatic++;
    else bucket.manual++;
  }
  return out;
}
