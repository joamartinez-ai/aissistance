import {
  accountSchema,
  contactSchema,
  entryCreateSchema,
  isoDate,
  taskCreateSchema,
  topicCreateSchema,
} from "@aissistance/core";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "../db/client";
import { accountRefs, areas, contacts, topics } from "../db/schema";
import type { Actor } from "./actor";
import { createEntry } from "./entries";
import { linkContact, upsertAccount, upsertContact } from "./reference";
import { createTask } from "./tasks";
import { createTopic, updateTopic } from "./topics";

export const importSchema = z.object({
  dry_run: z.boolean().default(false),
  topics: z
    .array(
      topicCreateSchema.extend({
        last_done_at: isoDate.optional(),
        tasks: z.array(taskCreateSchema).max(100).default([]),
        entries: z.array(entryCreateSchema).max(200).default([]),
        contacts: z.array(contactSchema).max(20).default([]),
      }),
    )
    .max(500)
    .default([]),
  contacts: z.array(contactSchema).max(500).default([]),
  accounts: z.array(accountSchema).max(500).default([]),
});
export type ImportInput = z.infer<typeof importSchema>;

export type ImportReport = {
  dry_run: boolean;
  created: { topics: number; tasks: number; entries: number; contacts: number; accounts: number };
  skipped: { type: string; name: string; reason: string }[];
};

class DryRunRollback extends Error {}

/**
 * Bulk import used for the initial Google Sheets migration. Existing topics (same title in the
 * same area), contacts (same name) and accounts (same provider) are skipped, so re-running an
 * import is safe. With dry_run, everything runs and is then rolled back.
 */
export async function importRows(tx: Tx, actor: Actor, input: ImportInput): Promise<ImportReport> {
  const report: ImportReport = {
    dry_run: input.dry_run,
    created: { topics: 0, tasks: 0, entries: 0, contacts: 0, accounts: 0 },
    skipped: [],
  };
  const run = async (t: Tx) => {
    const contactIds = new Map<string, string>();
    const ensureContact = async (c: z.infer<typeof contactSchema>) => {
      const key = c.name.toLowerCase();
      if (contactIds.has(key)) return contactIds.get(key) as string;
      const [existing] = await t
        .select({ id: contacts.id })
        .from(contacts)
        .where(sql`lower(${contacts.name}) = ${key}`);
      if (existing) {
        contactIds.set(key, existing.id);
        report.skipped.push({ type: "contact", name: c.name, reason: "already exists" });
        return existing.id;
      }
      const row = await upsertContact(t, actor, c);
      report.created.contacts++;
      contactIds.set(key, row.id);
      return row.id;
    };

    for (const c of input.contacts) await ensureContact(c);

    for (const a of input.accounts) {
      const [existing] = await t
        .select({ id: accountRefs.id })
        .from(accountRefs)
        .where(sql`lower(${accountRefs.provider}) = ${a.provider.toLowerCase()}`);
      if (existing) {
        report.skipped.push({ type: "account", name: a.provider, reason: "already exists" });
        continue;
      }
      await upsertAccount(t, actor, a);
      report.created.accounts++;
    }

    for (const item of input.topics) {
      const { tasks, entries, contacts: topicContacts, last_done_at, ...topicInput } = item;
      const [existing] = await t
        .select({ id: topics.id })
        .from(topics)
        .innerJoin(areas, eq(areas.id, topics.areaId))
        .where(
          and(eq(areas.slug, item.area), sql`lower(${topics.title}) = ${item.title.toLowerCase()}`),
        );
      if (existing) {
        report.skipped.push({ type: "topic", name: item.title, reason: "already exists" });
        continue;
      }
      const topic = await createTopic(t, actor, topicInput);
      report.created.topics++;
      if (last_done_at) await updateTopic(t, actor, topic.id, { last_done_at });
      for (const task of tasks) {
        await createTask(t, actor, topic.id, task);
        report.created.tasks++;
      }
      for (const entry of entries) {
        await createEntry(t, actor, topic.id, { ...entry, completes_cycle: false });
        report.created.entries++;
      }
      for (const c of topicContacts) {
        await linkContact(t, actor, topic.id, await ensureContact(c));
      }
    }
  };

  if (!input.dry_run) {
    await run(tx);
    return report;
  }
  try {
    await tx.transaction(async (sp) => {
      await run(sp);
      throw new DryRunRollback();
    });
  } catch (e) {
    if (!(e instanceof DryRunRollback)) throw e;
  }
  return report;
}
