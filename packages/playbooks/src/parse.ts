import { type Playbook, playbookSchema } from "@aissistance/core";
import { parse as parseYaml } from "yaml";

/** Parses a playbook file: YAML front matter between --- lines, then Markdown instructions. */
export function parsePlaybook(source: string, file = "playbook"): Playbook {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!match) throw new Error(`${file}: missing YAML front matter`);
  const meta = parseYaml(match[1] ?? "") as Record<string, unknown>;
  const result = playbookSchema.safeParse({ ...meta, instructions: (match[2] ?? "").trim() });
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`${file} is not a valid playbook:\n${issues.join("\n")}`);
  }
  return result.data;
}
