import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { DEFAULT_AREAS, normalizeEmail } from "@aissistance/core";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { systemDb } from "../db/client";
import { areas, loginCodes, users } from "../db/schema";
import { sendEmail } from "../email/send";
import { env } from "../env";

export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_WINDOW = 3;

function hashCode(email: string, code: string): string {
  return createHmac("sha256", env().SESSION_SECRET).update(`${email}:${code}`).digest("hex");
}

export type RequestResult = { ok: true } | { ok: false; reason: "invalid_email" | "rate_limited" };

/** Creates a 6-digit code for the email and sends it. Works for new and existing users. */
export async function requestLoginCode(rawEmail: string): Promise<RequestResult> {
  let email: string;
  try {
    email = normalizeEmail(rawEmail);
  } catch {
    return { ok: false, reason: "invalid_email" };
  }
  const db = systemDb();
  const since = new Date(Date.now() - CODE_TTL_MINUTES * 60_000);
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), gt(loginCodes.createdAt, since)));
  if ((recent?.n ?? 0) >= MAX_CODES_PER_WINDOW) return { ok: false, reason: "rate_limited" };

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  await db.insert(loginCodes).values({
    email,
    codeHash: hashCode(email, code),
    expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
  });
  await sendEmail({
    to: email,
    subject: `Tu código de acceso: ${code}`,
    text: `Tu código para entrar a aissistance es ${code}.\nVence en ${CODE_TTL_MINUTES} minutos. Si no lo pediste, ignorá este mensaje.`,
  });
  return { ok: true };
}

export type VerifyResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "invalid_code" | "expired" | "too_many_attempts" };

/** Checks the latest live code for the email. On success, creates the user if new. */
export async function verifyLoginCode(rawEmail: string, rawCode: string): Promise<VerifyResult> {
  let email: string;
  try {
    email = normalizeEmail(rawEmail);
  } catch {
    return { ok: false, reason: "invalid_code" };
  }
  const code = rawCode.replace(/\D/g, "");
  const db = systemDb();
  const [row] = await db
    .select()
    .from(loginCodes)
    .where(
      and(
        eq(loginCodes.email, email),
        isNull(loginCodes.consumedAt),
        gt(loginCodes.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(loginCodes.createdAt))
    .limit(1);
  if (!row) return { ok: false, reason: "expired" };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, reason: "too_many_attempts" };

  const expected = Buffer.from(row.codeHash, "hex");
  const actual = Buffer.from(hashCode(email, code), "hex");
  if (code.length !== 6 || !timingSafeEqual(expected, actual)) {
    await db
      .update(loginCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(loginCodes.id, row.id));
    return { ok: false, reason: "invalid_code" };
  }
  await db.update(loginCodes).set({ consumedAt: new Date() }).where(eq(loginCodes.id, row.id));
  const userId = await findOrCreateUser(email);
  return { ok: true, userId };
}

/** Returns the user id for the email, creating the user and its default areas if needed. */
export async function findOrCreateUser(email: string): Promise<string> {
  const db = systemDb();
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (existing) return existing.id;
    const [created] = await tx.insert(users).values({ email }).returning({ id: users.id });
    if (!created) throw new Error("could not create user");
    await tx.insert(areas).values(
      DEFAULT_AREAS.map((a) => ({
        userId: created.id,
        slug: a.slug,
        icon: a.icon,
        sortOrder: a.order,
      })),
    );
    return created.id;
  });
}
