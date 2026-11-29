import { readRoute, writeRoute } from "@/server/api/handler";
import { listTopics } from "@/server/repo/topics";
import { AREA_SLUGS, type AreaSlug, TOPIC_STATUSES } from "@aissistance/core";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx, { url }) => {
  const q = url.searchParams;
  const area = q.get("area") ?? undefined;
  const status = q.get("status") ?? undefined;
  return listTopics(tx, {
    area: AREA_SLUGS.includes(area as AreaSlug) ? (area as AreaSlug) : undefined,
    status: TOPIC_STATUSES.includes(status as never) ? status : undefined,
    tag: q.get("tag") ?? undefined,
    q: q.get("q")?.slice(0, 100) ?? undefined,
    includeArchived: q.get("include_archived") === "true",
  });
});

export const POST = writeRoute("topic.create");
