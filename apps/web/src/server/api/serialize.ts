const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Converts repository rows (camelCase, Dates) to API JSON (snake_case, ISO strings). */
export function toApi(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toApi);
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "userId") continue;
      // jsonb payloads written by agents keep their own keys.
      out[snake(k)] = k === "data" || k === "attributes" || k === "diff" ? v : toApi(v);
    }
    return out;
  }
  return value;
}
