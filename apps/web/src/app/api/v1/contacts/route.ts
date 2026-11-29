import { readRoute, writeRoute } from "@/server/api/handler";
import { listContacts } from "@/server/repo/reference";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx) => listContacts(tx));
export const POST = writeRoute("contact.create");
