import {
  BLOCK_KEY,
  type BlockData,
  type BlockPut,
  type contactSchema,
  taskCreateSchema,
} from "@aissistance/core";
import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "../db/client";
import { blocks, contacts } from "../db/schema";
import { diffOf, logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";
import { linkContact, upsertContact } from "./reference";
import { createTask } from "./tasks";
import { getTopic } from "./topics";

export type BlockRow = typeof blocks.$inferSelect;

function assertKey(key: string) {
  if (!BLOCK_KEY.test(key)) throw new NotFoundError("block");
}

export function listBlocks(tx: Tx, topicId: string) {
  assertId(topicId, "topic");
  return tx
    .select()
    .from(blocks)
    .where(eq(blocks.topicId, topicId))
    .orderBy(asc(blocks.sortOrder), asc(blocks.createdAt));
}

export async function getBlock(tx: Tx, topicId: string, key: string): Promise<BlockRow> {
  assertId(topicId, "topic");
  assertKey(key);
  const [row] = await tx
    .select()
    .from(blocks)
    .where(and(eq(blocks.topicId, topicId), eq(blocks.key, key)));
  if (!row) throw new NotFoundError("block");
  return row;
}

/** Creates or replaces the block with this key on the topic. */
export async function putBlock(
  tx: Tx,
  actor: Actor,
  topicId: string,
  key: string,
  input: BlockPut,
): Promise<BlockRow> {
  assertKey(key);
  await getTopic(tx, topicId);
  const [existing] = await tx
    .select()
    .from(blocks)
    .where(and(eq(blocks.topicId, topicId), eq(blocks.key, key)));
  let order = input.order;
  if (order === undefined && !existing) {
    const [max] = await tx
      .select({ n: sql<number>`coalesce(max(${blocks.sortOrder}), 0)::int` })
      .from(blocks)
      .where(eq(blocks.topicId, topicId));
    order = (max?.n ?? 0) + 10;
  }
  const values = {
    type: input.type,
    title: input.title ?? null,
    data: input.data,
    sources: input.sources,
    verifiedAt: input.verified_at ?? new Date(),
    writtenByTokenId: actor.tokenId ?? null,
    ...(order !== undefined ? { sortOrder: order } : {}),
  };
  const [row] = existing
    ? await tx
        .update(blocks)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(blocks.id, existing.id))
        .returning()
    : await tx
        .insert(blocks)
        .values({ ...values, userId: actor.userId, topicId, key })
        .returning();
  if (!row) throw new Error("write failed");
  await logActivity(tx, actor, {
    action: existing ? "block.update" : "block.create",
    targetType: "block",
    targetId: row.id,
    topicId,
    diff: existing
      ? { key, type: row.type, ...diffOf({ data: existing.data }, { data: row.data }) }
      : { key, type: row.type, title: row.title ?? key },
  });
  return row;
}

export async function deleteBlock(tx: Tx, actor: Actor, topicId: string, key: string) {
  const row = await getBlock(tx, topicId, key);
  await tx.delete(blocks).where(eq(blocks.id, row.id));
  await logActivity(tx, actor, {
    action: "block.delete",
    targetType: "block",
    targetId: row.id,
    topicId,
    diff: { key, type: row.type },
  });
}

/**
 * Picks one option from an options_list block: marks it chosen and saves its provider as a
 * contact linked to the topic, so the next cycle starts from the same provider.
 */
export async function chooseOption(
  tx: Tx,
  actor: Actor,
  topicId: string,
  key: string,
  itemKey: string,
): Promise<BlockRow> {
  const block = await getBlock(tx, topicId, key);
  if (block.type !== "options_list") throw new NotFoundError("options block");
  const data = block.data as BlockData<"options_list">;
  const item = data.items.find((i) => i.key === itemKey);
  if (!item) throw new NotFoundError("option");
  const p = item.provider;
  const [existing] = await tx
    .select({ id: contacts.id })
    .from(contacts)
    .where(sql`lower(${contacts.name}) = ${p.name.toLowerCase()}`);
  const contactInput: z.infer<typeof contactSchema> = {
    name: p.name,
    kind: p.kind ?? "provider",
    specialty: p.specialty,
    address: p.address,
    phone: p.phone,
    url: p.website,
    notes: p.notes,
  };
  const contactId = existing?.id ?? (await upsertContact(tx, actor, contactInput)).id;
  await linkContact(tx, actor, topicId, contactId);
  const [row] = await tx
    .update(blocks)
    .set({ data: { ...data, chosen_key: itemKey }, updatedAt: new Date() })
    .where(eq(blocks.id, block.id))
    .returning();
  await logActivity(tx, actor, {
    action: "block.choose",
    targetType: "block",
    targetId: block.id,
    topicId,
    diff: { key, title: p.name },
  });
  if (!row) throw new NotFoundError("block");
  return row;
}

/** "Ask my agent" button: turns an agent action into a task assigned to the agent. */
export async function delegateToAgent(tx: Tx, actor: Actor, topicId: string, title: string) {
  return createTask(
    tx,
    actor,
    topicId,
    taskCreateSchema.parse({ title: title.slice(0, 300), assignee: "agent" }),
  );
}
