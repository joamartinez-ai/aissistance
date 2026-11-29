import { m } from "@/i18n";

import { DEFAULT_TIMEZONE } from "@aissistance/core";

export const DEFAULT_TZ = DEFAULT_TIMEZONE;

export function formatDate(d: Date | null | undefined, tz = DEFAULT_TZ): string {
  if (!d) return m.due.noDate;
  return d.toLocaleDateString("es-AR", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(d: Date | null | undefined, tz = DEFAULT_TZ): string {
  if (!d) return m.due.noDate;
  return d.toLocaleString("es-AR", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Calendar day (YYYY-MM-DD) of a date in a timezone. */
export function dayKey(d: Date, tz = DEFAULT_TZ): string {
  return d.toLocaleDateString("en-CA", { timeZone: tz });
}

/** Value for <input type="date">. */
export function dateInputValue(d: Date | null | undefined, tz = DEFAULT_TZ): string {
  return d ? dayKey(d, tz) : "";
}

/** Whole calendar days from today to d, in the user's timezone (negative = past). */
export function daysFromToday(d: Date, now = new Date(), tz = DEFAULT_TZ): number {
  const a = Date.parse(dayKey(now, tz));
  const b = Date.parse(dayKey(d, tz));
  return Math.round((b - a) / 86_400_000);
}

export function dueLabel(d: Date | null | undefined, now = new Date(), tz = DEFAULT_TZ): string {
  if (!d) return m.due.noDate;
  const n = daysFromToday(d, now, tz);
  if (n < 0) return m.due.daysAgo(-n);
  if (n === 0) return m.due.today;
  return m.due.inDays(n);
}
