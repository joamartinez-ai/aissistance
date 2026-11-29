/**
 * A small, predictable subset of RFC 5545 RRULE: FREQ (DAILY, WEEKLY, MONTHLY, YEARLY) and
 * INTERVAL. That covers personal maintenance cycles ("every 6 months", "every year") and keeps
 * the next due date easy to explain. Due dates are calendar days stored at noon UTC.
 */

export const FREQS = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const;
export type Freq = (typeof FREQS)[number];
export type Rule = { freq: Freq; interval: number };

/** Common cycles offered by the rule picker. */
export const RULE_PRESETS = [
  "FREQ=WEEKLY",
  "FREQ=MONTHLY",
  "FREQ=MONTHLY;INTERVAL=3",
  "FREQ=MONTHLY;INTERVAL=6",
  "FREQ=YEARLY",
  "FREQ=YEARLY;INTERVAL=2",
] as const;

export class RuleError extends Error {}

export function parseRule(input: string): Rule {
  const body = input.trim().replace(/^RRULE:/i, "");
  if (!body) throw new RuleError("empty rule");
  const parts = new Map<string, string>();
  for (const part of body.split(";")) {
    if (!part) continue;
    const [k, v, ...rest] = part.split("=");
    if (!k || v === undefined || rest.length) throw new RuleError(`invalid part "${part}"`);
    parts.set(k.trim().toUpperCase(), v.trim().toUpperCase());
  }
  const freq = parts.get("FREQ");
  if (!freq || !(FREQS as readonly string[]).includes(freq)) {
    throw new RuleError("FREQ must be DAILY, WEEKLY, MONTHLY or YEARLY");
  }
  const rawInterval = parts.get("INTERVAL") ?? "1";
  const interval = Number(rawInterval);
  if (!/^\d+$/.test(rawInterval) || interval < 1 || interval > 1000) {
    throw new RuleError("INTERVAL must be a whole number from 1 to 1000");
  }
  for (const k of parts.keys()) {
    if (k !== "FREQ" && k !== "INTERVAL") throw new RuleError(`${k} is not supported yet`);
  }
  return { freq: freq as Freq, interval };
}

/** Canonical text for a rule, so equal rules compare equal ("FREQ=MONTHLY;INTERVAL=6"). */
export function formatRule(r: Rule): string {
  return r.interval === 1 ? `FREQ=${r.freq}` : `FREQ=${r.freq};INTERVAL=${r.interval}`;
}

export function normalizeRule(input: string): string {
  return formatRule(parseRule(input));
}

/** The calendar day of an instant in a timezone, as YYYY-MM-DD. */
export function localDay(at: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** A calendar day as the instant we store for it (noon UTC). */
export function dayToDate(day: string): Date {
  return new Date(`${day}T12:00:00Z`);
}

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Adds n periods to a calendar day; month ends clamp (31 Jan + 1 month = 28/29 Feb). */
function addPeriods(day: string, r: Rule, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const step = r.interval * n;
  let out: Date;
  if (r.freq === "DAILY" || r.freq === "WEEKLY") {
    out = new Date(Date.UTC(y, m - 1, d + step * (r.freq === "WEEKLY" ? 7 : 1)));
  } else {
    const months = r.freq === "YEARLY" ? step * 12 : step;
    const total = m - 1 + months;
    const ny = y + Math.floor(total / 12);
    const nm = ((total % 12) + 12) % 12;
    out = new Date(Date.UTC(ny, nm, Math.min(d, daysInMonth(ny, nm))));
  }
  return out.toISOString().slice(0, 10);
}

/**
 * The next due day after a cycle is completed.
 * - "completion": counts from the day it was done (dentist 6 months after the last visit).
 * - "schedule": keeps the original calendar (rent on the 10th, whenever it was paid), moving
 *   forward until the date is after the completion day.
 */
export function nextDueDay(
  rule: string | Rule,
  anchor: "completion" | "schedule",
  doneDay: string,
  previousDueDay?: string | null,
): string {
  const r = typeof rule === "string" ? parseRule(rule) : rule;
  if (anchor === "completion" || !previousDueDay) return addPeriods(doneDay, r, 1);
  for (let n = 1; n < 10_000; n++) {
    const next = addPeriods(previousDueDay, r, n);
    if (next > doneDay) return next;
  }
  throw new RuleError("could not find the next date");
}

/** Convenience wrapper over instants: completion instant and previous due in the user's tz. */
export function nextDueAt(
  topic: { recurrenceRule: string | null; recurrenceAnchor: string; nextDueAt: Date | null },
  doneAt: Date,
  tz: string,
): Date | null {
  if (!topic.recurrenceRule) return null;
  const anchor = topic.recurrenceAnchor === "schedule" ? "schedule" : "completion";
  const prev = topic.nextDueAt ? localDay(topic.nextDueAt, tz) : null;
  return dayToDate(nextDueDay(topic.recurrenceRule, anchor, localDay(doneAt, tz), prev));
}

export const DEFAULT_TIMEZONE = "America/Argentina/Buenos_Aires";

/** Adds whole days to a calendar day. */
export function addDays(day: string, n: number): string {
  const d = dayToDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Minutes the timezone is ahead of UTC at that instant (Buenos Aires: -180). */
function tzOffsetMinutes(at: Date, tz: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** The instant of a local wall-clock hour on a calendar day in a timezone. */
export function zonedTime(day: string, hour: number, tz: string, minute = 0): Date {
  const pad = (n: number) => String(n).padStart(2, "0");
  const guess = new Date(`${day}T${pad(hour)}:${pad(minute)}:00Z`);
  const first = new Date(guess.getTime() - tzOffsetMinutes(guess, tz) * 60_000);
  return new Date(guess.getTime() - tzOffsetMinutes(first, tz) * 60_000);
}
