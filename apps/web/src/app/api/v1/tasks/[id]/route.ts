import { writeRoute } from "@/server/api/handler";

export const dynamic = "force-dynamic";

export const PATCH = writeRoute("task.update");
export const DELETE = writeRoute("task.delete");
