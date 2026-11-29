import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadAll, render } from "../scripts/generate";
import { PLAYBOOKS } from "./index";
import { parsePlaybook } from "./parse";

describe("playbooks", () => {
  it("are all valid and src/generated.ts is up to date", () => {
    const all = loadAll();
    const current = readFileSync(join(import.meta.dirname, "playbooks.generated.ts"), "utf8");
    expect(current, "run: pnpm --filter @aissistance/playbooks generate").toBe(render(all));
    expect(PLAYBOOKS.map((p) => p.area).sort()).toEqual([
      "finance",
      "health",
      "home",
      "paperwork",
      "pets",
      "vehicles",
    ]);
  });

  it("reports what is wrong with an invalid playbook", () => {
    expect(() => parsePlaybook("---\nslug: x\ntitle: X\narea: moon\n---\nBody", "x.md")).toThrow(
      /x\.md is not a valid playbook[\s\S]*area/,
    );
    expect(() => parsePlaybook("no front matter")).toThrow(/front matter/);
  });
});
