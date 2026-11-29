"use server";

import { m } from "@/i18n";
import { dateInputValue } from "@/lib/format";
import { type FormState, formToObject } from "@/lib/forms";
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
  taskCreateSchema,
  topicCreateSchema,
  topicUpdateSchema,
} from "@aissistance/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";

/** Zod issues translated to Spanish for forms (the API keeps the English messages). */
function invalid(error: z.ZodError): FormState {
  const v = m.validation;
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (errors[key]) continue;
    let msg: string = v.generic;
    if (issue.code === "too_small") msg = v.required;
    else if (issue.code === "too_big" && issue.type === "string")
      msg = v.tooLong(Number(issue.maximum));
    else if (issue.code === "invalid_string" && issue.validation === "url") msg = v.url;
    else if (issue.code === "invalid_string" && issue.validation === "email") msg = v.email;
    else if (issue.code === "invalid_date") msg = v.date;
    else if (issue.code === "invalid_enum_value") msg = v.choice;
    else if (issue.code === "unrecognized_keys") msg = v.unknownField;
    else if (issue.code === "invalid_type" && issue.received === "undefined") msg = v.required;
    else if (issue.code === "custom" && /password/i.test(issue.message)) msg = v.password;
    else if (issue.code === "custom" && /card/i.test(issue.message)) msg = v.card;
    else if (issue.code === "custom" && /http/i.test(issue.message)) msg = v.url;
    errors[key] = msg;
  }
  return { errors, message: m.common.errorsTitle };
}

// Topics ----------------------------------------------------------------------------------

export async function createTopicAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const parsed = topicCreateSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error);
  const topic = await withUser(actor.userId, (tx) =>
    topicsRepo.createTopic(tx, actor, parsed.data),
  );
  redirect(`/topics/${topic.id}`);
}

export async function updateTopicAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const parsed = topicUpdateSchema.safeParse(formToObject(fd));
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
