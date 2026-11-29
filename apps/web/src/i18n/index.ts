import { type Messages, es } from "./es";

const catalogs: Record<string, Messages> = { es };

/** Messages for a locale, falling back to Spanish. */
export function messages(locale = "es"): Messages {
  return catalogs[locale] ?? es;
}

export const m = es;
