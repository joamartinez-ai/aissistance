import { z } from "zod";
import { AREA_SLUGS } from "./areas";
import { BLOCK_KEY, BLOCK_TYPES, type BlockType } from "./blocks";
import { RuleError, normalizeRule } from "./recurrence";

/**
 * A playbook describes how to handle one kind of topic: which blocks and fields the topic
 * should end up with, and instructions an agent follows to fill them. Playbooks live as
 * Markdown files with YAML front matter in packages/playbooks.
 */

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/, "lowercase letters, digits and dashes");

export const playbookFieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: z.string().min(1).max(80),
  type: z.enum(["text", "date", "number", "url"]).default("text"),
  required: z.boolean().default(false),
  hint: z.string().max(300).optional(),
});

export const playbookBlockSchema = z.object({
  key: z.string().regex(BLOCK_KEY),
  type: z.enum(BLOCK_TYPES as [BlockType, ...BlockType[]]),
  title: z.string().min(1).max(200),
  required: z.boolean().default(false),
  /** Days after which the block's information should be checked again. */
  stale_after_days: z.number().int().min(1).max(3650).optional(),
  hint: z.string().max(300).optional(),
});

export const playbookMetricSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_.]{0,59}$/),
  label: z.string().min(1).max(80),
  unit: z.string().max(10).optional(),
});

export const playbookSchema = z
  .object({
    slug,
    version: z.number().int().min(1).default(1),
    title: z.string().min(1).max(120),
    area: z.enum(AREA_SLUGS),
    summary: z.string().min(1).max(500),
    recurrence: z.string().optional(),
    recurrence_anchor: z.enum(["completion", "schedule"]).default("completion"),
    reminder_lead_days: z.array(z.number().int().min(0).max(365)).max(5).optional(),
    fields: z.array(playbookFieldSchema).max(20).default([]),
    blocks: z.array(playbookBlockSchema).max(20).default([]),
    metrics: z.array(playbookMetricSchema).max(20).default([]),
    /** Markdown instructions for agents. */
    instructions: z.string().min(1),
  })
  .superRefine((p, ctx) => {
    if (p.recurrence) {
      try {
        normalizeRule(p.recurrence);
      } catch (e) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recurrence"],
          message: e instanceof RuleError ? e.message : "invalid rule",
        });
      }
    }
    const dup = (keys: string[]) => keys.find((k, i) => keys.indexOf(k) !== i);
    const b = dup(p.blocks.map((x) => x.key));
    if (b)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["blocks"], message: `duplicate ${b}` });
    const f = dup(p.fields.map((x) => x.key));
    if (f)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fields"], message: `duplicate ${f}` });
  });
export type Playbook = z.infer<typeof playbookSchema>;
export type PlaybookBlock = z.infer<typeof playbookBlockSchema>;

/** What a topic following a playbook still lacks. */
export function playbookGaps(
  p: Pick<Playbook, "fields" | "blocks">,
  topic: { attributes: Record<string, unknown>; blockKeys: string[] },
): { fields: string[]; blocks: string[] } {
  const filled = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== "";
  return {
    fields: p.fields
      .filter((f) => f.required && !filled(topic.attributes[f.key]))
      .map((f) => f.key),
    blocks: p.blocks
      .filter((b) => b.required && !topic.blockKeys.includes(b.key))
      .map((b) => b.key),
  };
}

/* ---------- Metrics ---------- */

export const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

export const metricPutSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_.]{0,59}$/, "lowercase key like spend.total"),
  label: z.string().trim().min(1).max(80),
  period: z.string().regex(PERIOD, "period must be YYYY-MM"),
  value: z.number().finite(),
  unit: z.string().trim().max(10).default("ARS"),
  topic_id: z.string().uuid().optional(),
  breakdown: z
    .array(z.object({ label: z.string().trim().min(1).max(80), value: z.number().finite() }))
    .max(30)
    .default([]),
  note: z.string().trim().max(500).optional(),
});
export type MetricPut = z.infer<typeof metricPutSchema>;
