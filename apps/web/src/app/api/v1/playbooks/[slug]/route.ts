import { publicReadRoute } from "@/server/api/handler";
import { NotFoundError } from "@/server/repo/actor";
import { getPlaybook } from "@aissistance/playbooks";

export const dynamic = "force-dynamic";

export const GET = publicReadRoute(async ({ params }) => {
  const p = getPlaybook(params.slug);
  if (!p) throw new NotFoundError("playbook");
  return p;
});
