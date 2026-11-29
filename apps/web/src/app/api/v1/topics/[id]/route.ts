import { readRoute, writeRoute } from "@/server/api/handler";
import { listBlocks } from "@/server/repo/blocks";
import { listEntries } from "@/server/repo/entries";
import { listDocuments, listTopicContacts } from "@/server/repo/reference";
import { listTopicReminders } from "@/server/repo/reminders";
import { listTasks } from "@/server/repo/tasks";
import { getTopic } from "@/server/repo/topics";

export const dynamic = "force-dynamic";

export const GET = readRoute(async (tx, { params }) => {
  const id = params.id ?? "";
  const topic = await getTopic(tx, id);
  return {
    ...topic,
    tasks: await listTasks(tx, id),
    entries: (await listEntries(tx, id)).slice(0, 50),
    contacts: await listTopicContacts(tx, id),
    documents: await listDocuments(tx, id),
    blocks: await listBlocks(tx, id),
    reminders: await listTopicReminders(tx, id),
  };
});

export const PATCH = writeRoute("topic.update");
export const DELETE = writeRoute("topic.delete");
