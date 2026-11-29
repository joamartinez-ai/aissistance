import { icsEvent } from "@/lib/ics";
import { currentUserId } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { NotFoundError } from "@/server/repo/actor";
import { getBlock } from "@/server/repo/blocks";
import { getTopic } from "@/server/repo/topics";
import { blockDataSchemas } from "@aissistance/core";

export const dynamic = "force-dynamic";

/** Downloads an appointment block as an .ics file. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; key: string }> }) {
  const userId = await currentUserId();
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const { id, key } = await ctx.params;
  try {
    const { block, topic } = await withUser(userId, async (tx) => ({
      block: await getBlock(tx, id, key),
      topic: await getTopic(tx, id),
    }));
    const a = blockDataSchemas.appointment.safeParse(block.data);
    if (block.type !== "appointment" || !a.success)
      return new Response("Not found", { status: 404 });
    const body = icsEvent({
      uid: `${block.id}@aissistance`,
      start: a.data.starts_at,
      end: a.data.ends_at ?? new Date(a.data.starts_at.getTime() + 60 * 60_000),
      summary: `${topic.title}${a.data.provider ? ` · ${a.data.provider}` : ""}`,
      location: a.data.location,
      description: a.data.prep,
    });
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="turno-${key}.ics"`,
      },
    });
  } catch (e) {
    if (e instanceof NotFoundError) return new Response("Not found", { status: 404 });
    throw e;
  }
}
