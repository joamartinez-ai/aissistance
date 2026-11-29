import { readRoute, writeRoute } from "@/server/api/handler";
import { listTopicContacts } from "@/server/repo/reference";
import { getTopic } from "@/server/repo/topics";

export const dynamic = "force-dynamic";

export const GET = readRoute(async (tx, { params }) => {
  await getTopic(tx, params.id ?? "");
  return listTopicContacts(tx, params.id ?? "");
});
export const POST = writeRoute("topic.link_contact");
