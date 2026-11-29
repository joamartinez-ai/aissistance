import { readRoute } from "@/server/api/handler";
import { listBlocks } from "@/server/repo/blocks";
import { getTopic } from "@/server/repo/topics";

export const dynamic = "force-dynamic";

export const GET = readRoute(async (tx, { params }) => {
  await getTopic(tx, params.id ?? "");
  return listBlocks(tx, params.id ?? "");
});
