/** Permissions an agent token can hold. `read` covers every GET endpoint. */
export const SCOPES = [
  "read",
  "topics:write",
  "tasks:write",
  "entries:write",
  "reference:write",
  "blocks:write",
  "reminders:write",
  "metrics:write",
] as const;
export type Scope = (typeof SCOPES)[number];

export const AUTONOMY_MODES = ["direct", "propose"] as const;
export type Autonomy = (typeof AUTONOMY_MODES)[number];

export function hasScope(granted: readonly string[], needed: Scope): boolean {
  return granted.includes(needed);
}
