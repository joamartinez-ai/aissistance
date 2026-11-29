import { readRoute } from "@/server/api/handler";
import { areas } from "@/server/db/schema";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export const GET = readRoute((tx) =>
  tx.select({ id: areas.id, slug: areas.slug }).from(areas).orderBy(asc(areas.sortOrder)),
);
