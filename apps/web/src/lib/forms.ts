export type FormState = {
  ok?: boolean;
  errors?: Record<string, string>;
  message?: string;
  /** Extra data for the form to show, e.g. a token secret shown once. */
  data?: Record<string, string>;
};

/** FormData to a plain object. Repeated keys become arrays; File values are dropped. */
export function formToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (typeof value !== "string" || key.startsWith("$ACTION")) continue;
    const prev = out[key];
    if (prev === undefined) out[key] = value;
    else out[key] = Array.isArray(prev) ? [...prev, value] : [prev, value];
  }
  return out;
}
