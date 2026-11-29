import { and, desc, eq, sql } from "drizzle-orm";
import { getOperation } from "../api/operations";
import { toApi } from "../api/serialize";
import type { Tx } from "../db/client";
import { agentTokens, changeProposals } from "../db/schema";
import { logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";

export type ProposalRow = typeof changeProposals.$inferSelect;

export async function createProposal(
  tx: Tx,
  input: {
    userId: string;
    tokenId: string;
    operation: string;
    params: Record<string, string>;
    body: unknown;
    summary: string;
    reason?: string;
    sourceUrl?: string;
  },
): Promise<ProposalRow> {
  const [row] = await tx
    .insert(changeProposals)
    .values({
      userId: input.userId,
      tokenId: input.tokenId,
      operation: input.operation,
      payload: { params: input.params, body: input.body },
      summary: input.summary,
      reason: input.reason ?? null,
      sourceUrl: input.sourceUrl ?? null,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  return row;
}

export async function getProposal(tx: Tx, id: string): Promise<ProposalRow> {
  assertId(id, "proposal");
  const [row] = await tx.select().from(changeProposals).where(eq(changeProposals.id, id));
  if (!row) throw new NotFoundError("proposal");
  return row;
}

export function listProposals(tx: Tx, status = "pending") {
  return tx
    .select({ proposal: changeProposals, tokenName: agentTokens.name })
    .from(changeProposals)
    .innerJoin(agentTokens, eq(agentTokens.id, changeProposals.tokenId))
    .where(eq(changeProposals.status, status))
    .orderBy(desc(changeProposals.createdAt))
    .limit(100);
}

export async function countPendingProposals(tx: Tx): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(changeProposals)
    .where(eq(changeProposals.status, "pending"));
  return r?.n ?? 0;
}

/**
 * Applies a pending proposal as the agent that proposed it, noting that the user approved it.
 * A failure (for example, the topic was deleted meanwhile) marks it failed instead of throwing.
 */
export async function approveProposal(tx: Tx, user: Actor, id: string): Promise<ProposalRow> {
  const p = await getProposal(tx, id);
  if (p.status !== "pending") return p;
  const [token] = await tx.select().from(agentTokens).where(eq(agentTokens.id, p.tokenId));
  const op = getOperation(p.operation);
  if (!op || !token) throw new NotFoundError("operation");
  const agent: Actor = {
    type: "agent",
    userId: p.userId,
    tokenId: p.tokenId,
    label: token.name,
    reason: [p.reason, `aprobado por ${user.label}`].filter(Boolean).join(" · "),
    sourceUrl: p.sourceUrl ?? undefined,
  };
  try {
    const result = await tx.transaction(async (sp) => {
      const body = op.body.parse(p.payload.body);
      return op.apply(sp, agent, p.payload.params, body as never);
    });
    const [row] = await tx
      .update(changeProposals)
      .set({ status: "approved", decidedAt: new Date(), result: toApi(result) as object })
      .where(and(eq(changeProposals.id, id), eq(changeProposals.status, "pending")))
      .returning();
    return row ?? p;
  } catch (e) {
    const [row] = await tx
      .update(changeProposals)
      .set({ status: "failed", decidedAt: new Date(), error: String((e as Error).message) })
      .where(eq(changeProposals.id, id))
      .returning();
    return row ?? p;
  }
}

export async function rejectProposal(tx: Tx, user: Actor, id: string): Promise<ProposalRow> {
  const p = await getProposal(tx, id);
  if (p.status !== "pending") return p;
  const [row] = await tx
    .update(changeProposals)
    .set({ status: "rejected", decidedAt: new Date() })
    .where(eq(changeProposals.id, id))
    .returning();
  await logActivity(tx, user, {
    action: "proposal.reject",
    targetType: "proposal",
    targetId: id,
    diff: { summary: p.summary },
  });
  return row ?? p;
}
