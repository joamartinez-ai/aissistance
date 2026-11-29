/** Who is making a change. Every write is attributed to an actor in the activity log. */
export type Actor = {
  type: "user" | "agent" | "system";
  userId: string;
  tokenId?: string;
  label: string;
  reason?: string;
  sourceUrl?: string;
};

export function userActor(userId: string, email: string): Actor {
  return { type: "user", userId, label: email };
}

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Throws NotFoundError for ids that are not UUIDs, instead of a database error. */
export function assertId(id: string, what: string): void {
  if (!UUID.test(id)) throw new NotFoundError(what);
}
