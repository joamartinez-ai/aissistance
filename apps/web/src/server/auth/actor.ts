import { type Actor, userActor } from "../repo/actor";
import { requireUser } from "./current-user";

/** The signed-in user as an actor for writes. */
export async function requireActor(): Promise<Actor & { email: string; timezone: string }> {
  const user = await requireUser();
  return { ...userActor(user.id, user.email), email: user.email, timezone: user.timezone };
}
