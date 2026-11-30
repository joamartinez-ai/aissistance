"use server";

import { m } from "@/i18n";
import { dateInputValue } from "@/lib/format";
import { type FormState, formToObject } from "@/lib/forms";
import { invalid } from "@/lib/invalid";
import { requireActor } from "@/server/auth/actor";
import { withUser } from "@/server/db/client";
import * as entriesRepo from "@/server/repo/entries";
import * as ref from "@/server/repo/reference";
import * as tasksRepo from "@/server/repo/tasks";
import * as topicsRepo from "@/server/repo/topics";
import {
  TASK_STATUSES,
  accountSchema,
  contactSchema,
  documentSchema,
  entryCreateSchema,
  isAutomatic,
  paymentOf,
  taskCreateSchema,
  topicCreateSchema,
  topicUpdateSchema,
} from "@aissistance/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";

/** The rule picker sends a preset and an optional raw RRULE; the raw one wins when filled. */
function topicForm(fd: FormData): Record<string, unknown> {
  const obj = formToObject(fd);
  if ("recurrence_preset" in obj) {
    const custom = String(obj.recurrence_custom ?? "").trim();
    obj.recurrence_rule = custom || obj.recurrence_preset;
    obj.recurrence_preset = undefined;
    obj.recurrence_custom = undefined;
  }
  // Playbook fields arrive as attr__<key>; an emptied field removes the attribute.
  const attributes: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!k.startsWith("attr__")) continue;
    obj[k] = undefined;
    const value = String(v).trim();
    attributes[k.slice(6)] = value === "" ? null : value;
  }
  if (Object.keys(attributes).length) obj.attributes = attributes;
  return obj;
}

// Topics ----------------------------------------------------------------------------------

export async function createTopicAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const parsed = topicCreateSchema.safeParse(topicForm(fd));
  if (!parsed.success) return invalid(parsed.error);
  const topic = await withUser(actor.userId, (tx) =>
    topicsRepo.createTopic(tx, actor, parsed.data),
  );
  redirect(`/topics/${topic.id}`);
}

export async function updateTopicAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const parsed = topicUpdateSchema.safeParse(topicForm(fd));
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) => topicsRepo.updateTopic(tx, actor, id, parsed.data));
  redirect(`/topics/${id}`);
}

export async function setTopicStatusAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const parsed = topicUpdateSchema.parse({ status: fd.get("status") });
  await withUser(actor.userId, (tx) => topicsRepo.updateTopic(tx, actor, id, parsed));
  revalidatePath(`/topics/${id}`);
}

export async function deleteTopicAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const topic = await withUser(actor.userId, async (tx) => {
    const t = await topicsRepo.getTopic(tx, id);
    await topicsRepo.deleteTopic(tx, actor, id);
    return t;
  });
  redirect(`/areas/${topic.areaSlug}`);
}

// Tasks -----------------------------------------------------------------------------------

export async function createTaskAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  const parsed = taskCreateSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) => tasksRepo.createTask(tx, actor, topicId, parsed.data));
  revalidatePath(`/topics/${topicId}`);
  return { ok: true };
}

export async function setTaskStatusAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const status = String(fd.get("status")) as (typeof TASK_STATUSES)[number];
  if (!TASK_STATUSES.includes(status)) return;
  const task = await withUser(actor.userId, (tx) =>
    tasksRepo.updateTask(tx, actor, id, { status }),
  );
  revalidatePath(`/topics/${task.topicId}`);
  revalidatePath("/");
}

export async function deleteTaskAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const topicId = String(fd.get("topic_id"));
  await withUser(actor.userId, (tx) => tasksRepo.deleteTask(tx, actor, id));
  revalidatePath(`/topics/${topicId}`);
}

// Entries ---------------------------------------------------------------------------------

export async function createEntryAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  const raw = formToObject(fd);
  // A date of "today" means "now", so the entry sorts correctly in the timeline.
  if (raw.occurred_at === dateInputValue(new Date(), actor.timezone)) raw.occurred_at = undefined;
  const linkUrl = String(raw.link_url ?? "").trim();
  const input = {
    ...raw,
    links: linkUrl ? [{ label: String(raw.link_label || linkUrl), url: linkUrl }] : [],
  };
  const parsed = entryCreateSchema.safeParse(input);
  if (!parsed.success) {
    const state = invalid(parsed.error);
    if (state.errors?.["links.0.url"]) state.errors.link_url = state.errors["links.0.url"];
    return state;
  }
  await withUser(actor.userId, (tx) => entriesRepo.createEntry(tx, actor, topicId, parsed.data));
  revalidatePath(`/topics/${topicId}`);
  return { ok: true };
}

/**
 * One-tap "done" from the dashboard: records an entry that completes the cycle. A confirmed
 * automatic payment is dated on its due day, so a late confirmation does not shift the schedule.
 */
export async function quickDoneAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  await withUser(actor.userId, async (tx) => {
    const topic = await topicsRepo.getTopic(tx, id);
    const payment = paymentOf(topic);
    const automatic = isAutomatic(topic);
    const occurredAt =
      automatic && topic.nextDueAt && topic.nextDueAt < new Date() ? topic.nextDueAt : undefined;
    await entriesRepo.createEntry(
      tx,
      actor,
      id,
      entryCreateSchema.parse({
        kind: payment || topic.areaSlug === "finance" ? "payment" : "note",
        summary: automatic ? m.home.confirmSummary : m.home.doneSummary,
        occurred_at: occurredAt?.toISOString(),
        completes_cycle: true,
      }),
    );
  });
  revalidatePath("/");
  revalidatePath(`/topics/${id}`);
}

export async function deleteEntryAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const topicId = String(fd.get("topic_id"));
  await withUser(actor.userId, (tx) => entriesRepo.deleteEntry(tx, actor, id));
  revalidatePath(`/topics/${topicId}`);
}

// Documents and contacts on a topic -------------------------------------------------------

export async function createDocumentAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  const parsed = documentSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) => ref.createDocument(tx, actor, topicId, parsed.data));
  revalidatePath(`/topics/${topicId}`);
  return { ok: true };
}

export async function deleteDocumentAction(fd: FormData) {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => ref.deleteDocument(tx, actor, String(fd.get("id"))));
  revalidatePath(`/topics/${String(fd.get("topic_id"))}`);
}

export async function linkContactAction(fd: FormData) {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  const contactId = String(fd.get("contact_id") ?? "");
  if (!contactId) return;
  await withUser(actor.userId, (tx) => ref.linkContact(tx, actor, topicId, contactId));
  revalidatePath(`/topics/${topicId}`);
}

export async function unlinkContactAction(fd: FormData) {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  await withUser(actor.userId, (tx) =>
    ref.unlinkContact(tx, actor, topicId, String(fd.get("contact_id"))),
  );
  revalidatePath(`/topics/${topicId}`);
}

// Accounts and contacts -------------------------------------------------------------------

export async function saveAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const { id, ...rest } = formToObject(fd);
  const parsed = accountSchema.safeParse(rest);
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) =>
    ref.upsertAccount(tx, actor, parsed.data, id ? String(id) : undefined),
  );
  revalidatePath("/accounts");
  return { ok: true };
}

export async function deleteAccountAction(fd: FormData) {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => ref.deleteAccount(tx, actor, String(fd.get("id"))));
  revalidatePath("/accounts");
}

export async function saveContactAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const { id, ...rest } = formToObject(fd);
  const parsed = contactSchema.safeParse(rest);
  if (!parsed.success) return invalid(parsed.error);
  await withUser(actor.userId, (tx) =>
    ref.upsertContact(tx, actor, parsed.data, id ? String(id) : undefined),
  );
  revalidatePath("/contacts");
  return { ok: true };
}

export async function deleteContactAction(fd: FormData) {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => ref.deleteContact(tx, actor, String(fd.get("id"))));
  revalidatePath("/contacts");
}
