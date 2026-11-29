import { readRoute, writeRoute } from "@/server/api/handler";
import { listReminders } from "@/server/repo/reminders";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx) => listReminders(tx));
export const POST = writeRoute("reminder.create");
