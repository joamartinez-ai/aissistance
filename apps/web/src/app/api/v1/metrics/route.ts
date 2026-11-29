import { readRoute, writeRoute } from "@/server/api/handler";
import { listMetrics } from "@/server/repo/metrics";

export const dynamic = "force-dynamic";

/** ?key=spend.total (repeatable) and ?topic_id= filter the list. */
export const GET = readRoute((tx, { url }) =>
  listMetrics(tx, {
    keys: url.searchParams.getAll("key"),
    topicId: url.searchParams.get("topic_id") ?? undefined,
  }),
);
export const POST = writeRoute("metric.put");
