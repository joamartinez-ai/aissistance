import type { AccountInput, ContactInput, DocumentInput } from "@aissistance/core";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import type { Tx } from "../db/client";
import { accountRefs, contacts, documents, topicContacts } from "../db/schema";
import { logActivity } from "./activity";
import { type Actor, NotFoundError, assertId } from "./actor";
import { getTopic } from "./topics";

// Accounts --------------------------------------------------------------------------------

export function listAccounts(tx: Tx) {
  return tx.select().from(accountRefs).orderBy(asc(accountRefs.status), asc(accountRefs.provider));
}

export async function upsertAccount(tx: Tx, actor: Actor, input: AccountInput, id?: string) {
  const values = {
    provider: input.provider,
    usernameHint: input.username_hint ?? null,
    url: input.url ?? null,
    status: input.status,
    notes: input.notes ?? null,
  };
  const [row] = id
    ? await tx
        .update(accountRefs)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(accountRefs.id, id))
        .returning()
    : await tx
        .insert(accountRefs)
        .values({ ...values, userId: actor.userId })
        .returning();
  if (!row) throw new NotFoundError("account");
  await logActivity(tx, actor, {
    action: id ? "account.update" : "account.create",
    targetType: "account",
    targetId: row.id,
    diff: { provider: row.provider, status: row.status },
  });
  return row;
}

export async function deleteAccount(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx.delete(accountRefs).where(eq(accountRefs.id, id)).returning();
  if (!row) throw new NotFoundError("account");
  await logActivity(tx, actor, {
    action: "account.delete",
    targetType: "account",
    targetId: id,
    diff: { provider: row.provider },
  });
}

// Contacts --------------------------------------------------------------------------------

export function listContacts(tx: Tx) {
  return tx.select().from(contacts).orderBy(asc(contacts.name));
}

export async function getContact(tx: Tx, id: string) {
  assertId(id, "contact");
  const [row] = await tx.select().from(contacts).where(eq(contacts.id, id));
  if (!row) throw new NotFoundError("contact");
  return row;
}

export async function upsertContact(tx: Tx, actor: Actor, input: ContactInput, id?: string) {
  const values = {
    name: input.name,
    kind: input.kind,
    specialty: input.specialty ?? null,
    address: input.address ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    url: input.url ?? null,
    notes: input.notes ?? null,
  };
  const [row] = id
    ? await tx
        .update(contacts)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(contacts.id, id))
        .returning()
    : await tx
        .insert(contacts)
        .values({ ...values, userId: actor.userId })
        .returning();
  if (!row) throw new NotFoundError("contact");
  await logActivity(tx, actor, {
    action: id ? "contact.update" : "contact.create",
    targetType: "contact",
    targetId: row.id,
    diff: { name: row.name },
  });
  return row;
}

export async function deleteContact(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx.delete(contacts).where(eq(contacts.id, id)).returning();
  if (!row) throw new NotFoundError("contact");
  await logActivity(tx, actor, {
    action: "contact.delete",
    targetType: "contact",
    targetId: id,
    diff: { name: row.name },
  });
}

export function listTopicContacts(tx: Tx, topicId: string) {
  return tx
    .select({ contact: contacts })
    .from(topicContacts)
    .innerJoin(contacts, eq(contacts.id, topicContacts.contactId))
    .where(eq(topicContacts.topicId, topicId))
    .orderBy(asc(contacts.name))
    .then((rows) => rows.map((r) => r.contact));
}

export async function linkContact(tx: Tx, actor: Actor, topicId: string, contactId: string) {
  await getTopic(tx, topicId);
  const contact = await getContact(tx, contactId);
  await tx
    .insert(topicContacts)
    .values({ userId: actor.userId, topicId, contactId })
    .onConflictDoNothing();
  await logActivity(tx, actor, {
    action: "topic.link_contact",
    targetType: "contact",
    targetId: contactId,
    topicId,
    diff: { name: contact.name },
  });
}

export async function unlinkContact(tx: Tx, actor: Actor, topicId: string, contactId: string) {
  await tx
    .delete(topicContacts)
    .where(and(eq(topicContacts.topicId, topicId), eq(topicContacts.contactId, contactId)));
  await logActivity(tx, actor, {
    action: "topic.unlink_contact",
    targetType: "contact",
    targetId: contactId,
    topicId,
  });
}

// Documents -------------------------------------------------------------------------------

export function listDocuments(tx: Tx, topicId: string) {
  return tx
    .select()
    .from(documents)
    .where(eq(documents.topicId, topicId))
    .orderBy(asc(documents.title));
}

export function listExpiringDocuments(tx: Tx) {
  return tx
    .select()
    .from(documents)
    .where(isNotNull(documents.expiresAt))
    .orderBy(asc(documents.expiresAt));
}

export async function createDocument(tx: Tx, actor: Actor, topicId: string, input: DocumentInput) {
  await getTopic(tx, topicId);
  const [row] = await tx
    .insert(documents)
    .values({
      userId: actor.userId,
      topicId,
      title: input.title,
      url: input.url,
      expiresAt: input.expires_at ?? null,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  await logActivity(tx, actor, {
    action: "document.create",
    targetType: "document",
    targetId: row.id,
    topicId,
    diff: { title: row.title },
  });
  return row;
}

export async function deleteDocument(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx.delete(documents).where(eq(documents.id, id)).returning();
  if (!row) throw new NotFoundError("document");
  await logActivity(tx, actor, {
    action: "document.delete",
    targetType: "document",
    targetId: id,
    topicId: row.topicId,
    diff: { title: row.title },
  });
}
