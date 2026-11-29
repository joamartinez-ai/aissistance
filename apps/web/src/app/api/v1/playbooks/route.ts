import { publicReadRoute } from "@/server/api/handler";
import { PLAYBOOKS } from "@aissistance/playbooks";

export const dynamic = "force-dynamic";

/** Playbook summaries. GET /playbooks/{slug} returns the full playbook with instructions. */
export const GET = publicReadRoute(async () => PLAYBOOKS.map(({ instructions: _, ...p }) => p));
