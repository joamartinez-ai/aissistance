import { z } from "zod";
import { isoDate, safeUrl } from "./schemas";

/**
 * The block catalog. Agents fill typed blocks; the app renders them. Unknown block types are
 * rejected; unknown fields inside a block are kept but not rendered.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const digits = (s: string) => s.replace(/[^\d]/g, "");

export const ACTION_KINDS = [
  "web",
  "phone",
  "whatsapp",
  "email",
  "map",
  "agent",
  "in_person",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

const actionBase = z.object({
  kind: z.enum(ACTION_KINDS),
  label: text(80),
  target: z.string().trim().max(2000).optional(),
  who: z.enum(["user", "agent"]).default("user"),
  note: z.string().trim().max(300).optional(),
  verified_at: isoDate.optional(),
  source_url: safeUrl.optional(),
});

/** Normalises each action's target to a safe, clickable link for its kind. */
export const actionSchema = actionBase.passthrough().transform((a, ctx) => {
  const t = a.target ?? "";
  const fail = (message: string) => {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target"], message });
    return z.NEVER;
  };
  switch (a.kind) {
    case "web":
    case "map": {
      const r = safeUrl.safeParse(t);
      return r.success ? { ...a, target: r.data } : fail("web and map actions need an http(s) URL");
    }
    case "phone": {
      const d = digits(t);
      if (d.length < 6 || d.length > 15) return fail("phone actions need a phone number");
      return { ...a, target: `tel:+${d}` };
    }
    case "whatsapp": {
      if (/^https:\/\/wa\.me\/\d{6,15}(\?text=[^\s]*)?$/.test(t)) return { ...a, target: t };
      const d = digits(t);
      if (d.length < 6 || d.length > 15)
        return fail("whatsapp actions need a number or a wa.me link");
      return { ...a, target: `https://wa.me/${d}` };
    }
    case "email": {
      const addr = t.replace(/^mailto:/i, "");
      return z.string().email().safeParse(addr).success
        ? { ...a, target: `mailto:${addr}` }
        : fail("email actions need an email address");
    }
    case "agent":
      return { ...a, target: undefined, who: "agent" as const };
    case "in_person":
      return { ...a, target: t || undefined };
  }
});
export type BlockAction = z.infer<typeof actionSchema>;

export const providerSchema = z
  .object({
    name: text(200),
    kind: z.string().trim().max(60).optional(),
    specialty: z.string().trim().max(200).optional(),
    address: z.string().trim().max(500).optional(),
    map_url: safeUrl.optional(),
    phone: z.string().trim().max(40).optional(),
    website: safeUrl.optional(),
    hours: z.string().trim().max(300).optional(),
    rating: z
      .object({
        value: z.number().min(0).max(5),
        count: z.number().int().min(0).optional(),
        source: z.string().trim().max(60).default("unknown"),
      })
      .optional(),
    coverage: z
      .object({
        plan: z.string().trim().max(200).optional(),
        status: z.enum(["accepted", "not_accepted", "unknown"]).default("unknown"),
        note: z.string().trim().max(300).optional(),
      })
      .optional(),
    distance_km: z.number().min(0).max(20000).optional(),
    notes: z.string().trim().max(1000).optional(),
    actions: z.array(actionSchema).max(10).default([]),
  })
  .passthrough();
export type Provider = z.infer<typeof providerSchema>;

export const blockDataSchemas = {
  provider_card: providerSchema,
  options_list: z
    .object({
      criteria: z.array(z.string().trim().max(80)).max(10).default([]),
      items: z
        .array(
          z
            .object({
              key: z
                .string()
                .trim()
                .regex(/^[a-z0-9][a-z0-9_-]{0,59}$/i),
              rank: z.number().int().min(1).optional(),
              why: z.string().trim().max(500).optional(),
              provider: providerSchema,
            })
            .passthrough(),
        )
        .min(1)
        .max(20),
      chosen_key: z.string().optional(),
    })
    .passthrough(),
  action_buttons: z.object({ actions: z.array(actionSchema).min(1).max(12) }).passthrough(),
  appointment: z
    .object({
      starts_at: isoDate,
      ends_at: isoDate.optional(),
      provider: z.string().trim().max(200).optional(),
      location: z.string().trim().max(500).optional(),
      prep: z.string().trim().max(1000).optional(),
      status: z.enum(["booked", "confirmed", "cancelled", "done"]).default("booked"),
      confirmation_code: z.string().trim().max(100).optional(),
    })
    .passthrough(),
  requirements: z
    .object({
      documents: z.array(z.string().trim().max(200)).max(30).default([]),
      accounts: z
        .array(
          z.object({
            provider: text(200),
            url: safeUrl.optional(),
            status: z.enum(["exists", "needed", "pending", "unknown"]).default("unknown"),
          }),
        )
        .max(20)
        .default([]),
      costs: z
        .array(
          z.object({
            label: text(200),
            amount: z.number().min(0),
            currency: z.string().trim().length(3).default("ARS"),
          }),
        )
        .max(20)
        .default([]),
      notes: z.string().trim().max(1000).optional(),
    })
    .passthrough(),
  steps: z
    .object({
      items: z
        .array(
          z.object({
            title: text(300),
            status: z.enum(["todo", "done", "skipped"]).default("todo"),
            who: z.enum(["user", "agent"]).default("user"),
            note: z.string().trim().max(500).optional(),
          }),
        )
        .min(1)
        .max(50),
    })
    .passthrough(),
  key_facts: z
    .object({
      items: z
        .array(
          z.object({
            label: text(100),
            value: text(500),
            source_url: safeUrl.optional(),
          }),
        )
        .min(1)
        .max(40),
    })
    .passthrough(),
  note: z.object({ text: text(5000) }).passthrough(),
} as const;

export const BLOCK_TYPES = Object.keys(blockDataSchemas) as (keyof typeof blockDataSchemas)[];
export type BlockType = keyof typeof blockDataSchemas;
export type BlockData<T extends BlockType> = z.infer<(typeof blockDataSchemas)[T]>;

export const BLOCK_KEY = /^[a-z0-9][a-z0-9_-]{0,59}$/i;

export const blockPutSchema = z
  .object({
    type: z.enum(BLOCK_TYPES as [BlockType, ...BlockType[]]),
    title: z.string().trim().max(200).optional(),
    order: z.number().int().min(0).max(1000).optional(),
    data: z.record(z.unknown()),
    sources: z.array(safeUrl).max(20).default([]),
    verified_at: isoDate.optional(),
  })
  .transform((b, ctx) => {
    const r = blockDataSchemas[b.type].safeParse(b.data);
    if (!r.success) {
      for (const issue of r.error.issues) {
        ctx.addIssue({ ...issue, path: ["data", ...issue.path] });
      }
      return z.NEVER;
    }
    return { ...b, data: r.data as Record<string, unknown> };
  });
export type BlockPut = z.infer<typeof blockPutSchema>;

export const blockChooseSchema = z.object({ item_key: z.string().trim().min(1).max(60) });

/** Default age after which a block is flagged as possibly stale. Playbooks can override it. */
export const DEFAULT_STALE_AFTER_DAYS = 90;

export function isStale(
  verifiedAt: Date | null | undefined,
  staleAfterDays = DEFAULT_STALE_AFTER_DAYS,
  now = new Date(),
): boolean {
  if (!verifiedAt) return false;
  return now.getTime() - verifiedAt.getTime() > staleAfterDays * 86_400_000;
}
