import { readRoute, writeRoute } from "@/server/api/handler";
import { listAccounts } from "@/server/repo/reference";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx) => listAccounts(tx));
export const POST = writeRoute("account.create");
