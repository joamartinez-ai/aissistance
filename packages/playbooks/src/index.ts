import type { Playbook } from "@aissistance/core";
import { GENERATED } from "./playbooks.generated";

export const PLAYBOOKS: readonly Playbook[] = GENERATED;

export function getPlaybook(slug: string | null | undefined): Playbook | undefined {
  return slug ? PLAYBOOKS.find((p) => p.slug === slug) : undefined;
}
