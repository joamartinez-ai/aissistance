import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withUser } from "../db/client";
import { users } from "../db/schema";
import { env } from "../env";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export async function currentUserId(): Promise<string | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value, env().SESSION_SECRET);
}

/** The signed-in user, or a redirect to /login. */
export async function requireUser() {
  const id = await currentUserId();
  if (!id) redirect("/login");
  const user = await withUser(id, async (tx) => {
    const [u] = await tx.select().from(users).where(eq(users.id, id));
    return u;
  });
  if (!user) redirect("/login");
  return user;
}
