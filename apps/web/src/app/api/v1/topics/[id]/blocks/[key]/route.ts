import { readRoute, writeRoute } from "@/server/api/handler";
import { getBlock } from "@/server/repo/blocks";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx, { params }) => getBlock(tx, params.id ?? "", params.key ?? ""));
export const PUT = writeRoute("block.put");
export const DELETE = writeRoute("block.delete");
