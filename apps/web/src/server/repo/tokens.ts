import { createHash, randomBytes } from "node:crypto";
import type { Autonomy, Scope } from "@aissistance/core";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { systemDb } from "../db/client";
import { activityLog, agentTokens } from "../db/schema";
import { logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";

export type TokenRow = typeof agentTokens.$inferSelect;

export function hashToken(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export type NewToken = {
  name: string;
  scopes: Scope[];
  autonomy: Autonomy;
  writesPerMinute?: number;
};

/** Creates a token and returns the secret once. Only its hash is stored. */
export async function createToken(tx: Tx, actor: Actor, input: NewToken) {
  const secret = `aiss_${randomBytes(32).toString("base64url")}`;
  const [row] = await tx
    .insert(agentTokens)
    .values({
      userId: actor.userId,
      name: input.name,
      tokenPrefix: secret.slice(0, 10),
      tokenHash: hashToken(secret),
      scopes: input.scopes,
      autonomy: input.autonomy,
      writesPerMinute: input.writesPerMinute ?? 60,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  await logActivity(tx, actor, {
    action: "token.create",
    targetType: "token",
    targetId: row.id,
    diff: { name: row.name, scopes: row.scopes, autonomy: row.autonomy },
  });
  return { token: row, secret };
}

export function listTokens(tx: Tx) {
  return tx
    .select()
    .from(agentTokens)
    .orderBy(isNull(agentTokens.revokedAt), desc(agentTokens.createdAt));
}

export async function updateToken(
  tx: Tx,
  actor: Actor,
  id: string,
  patch: Partial<Pick<TokenRow, "autonomy" | "scopes" | "writesPerMinute">>,
) {
  assertId(id, "token");
  const [row] = await tx.update(agentTokens).set(patch).where(eq(agentTokens.id, id)).returning();
  if (!row) throw new NotFoundError("token");
  await logActivity(tx, actor, {
    action: "token.update",
    targetType: "token",
    targetId: id,
    diff: { name: row.name, ...patch },
  });
  return row;
}

export async function revokeToken(tx: Tx, actor: Actor, id: string) {
  assertId(id, "token");
  const [row] = await tx
    .update(agentTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(agentTokens.id, id), isNull(agentTokens.revokedAt)))
    .returning();
  if (!row) throw new NotFoundError("token");
  await logActivity(tx, actor, {
    action: "token.revoke",
    targetType: "token",
    targetId: id,
    diff: { name: row.name },
  });
}

export function listTokenActivity(tx: Tx, tokenId: string, limit = 10) {
  return tx
    .select()
    .from(activityLog)
    .where(eq(activityLog.actorTokenId, tokenId))
    .orderBy(desc(activityLog.createdAt))
    .limit(limit);
}

/** Looks a bearer secret up with the privileged connection. Null when unknown or revoked. */
export async function findActiveToken(secret: string): Promise<TokenRow | null> {
  if (!secret.startsWith("aiss_") || secret.length > 200) return null;
  const [row] = await systemDb()
    .select()
    .from(agentTokens)
    .where(and(eq(agentTokens.tokenHash, hashToken(secret)), isNull(agentTokens.revokedAt)));
  return row ?? null;
}

export async function touchToken(id: string): Promise<void> {
  await systemDb()
    .update(agentTokens)
    .set({ lastUsedAt: new Date(), requestCount: sql`${agentTokens.requestCount} + 1` })
    .where(eq(agentTokens.id, id));
}
