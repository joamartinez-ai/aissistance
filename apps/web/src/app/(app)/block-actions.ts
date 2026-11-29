"use server";

import { requireActor } from "@/server/auth/actor";
import { withUser } from "@/server/db/client";
import { chooseOption, delegateToAgent, deleteBlock } from "@/server/repo/blocks";
import { revalidatePath } from "next/cache";

export async function chooseOptionAction(fd: FormData) {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  await withUser(actor.userId, (tx) =>
    chooseOption(tx, actor, topicId, String(fd.get("key")), String(fd.get("item_key"))),
  );
  revalidatePath(`/topics/${topicId}`);
}

export async function delegateAction(fd: FormData) {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  await withUser(actor.userId, (tx) =>
    delegateToAgent(tx, actor, topicId, String(fd.get("title") ?? "")),
  );
  revalidatePath(`/topics/${topicId}`);
}

export async function deleteBlockAction(fd: FormData) {
  const actor = await requireActor();
  const topicId = String(fd.get("topic_id"));
  await withUser(actor.userId, (tx) => deleteBlock(tx, actor, topicId, String(fd.get("key"))));
  revalidatePath(`/topics/${topicId}`);
}
