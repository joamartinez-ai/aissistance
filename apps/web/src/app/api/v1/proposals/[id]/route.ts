import { readRoute } from "@/server/api/handler";
import { getProposal } from "@/server/repo/proposals";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx, { params }) => getProposal(tx, params.id ?? ""));
