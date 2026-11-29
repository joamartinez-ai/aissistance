import { randomUUID } from "node:crypto";
import { findOrCreateUser } from "@/server/auth/otp";

/** Creates a fresh user with default areas and returns its id. */
export async function makeUser(): Promise<string> {
  return findOrCreateUser(`test-${randomUUID()}@example.com`);
}
