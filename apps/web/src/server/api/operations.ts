import {
  type Scope,
  accountSchema,
  blockChooseSchema,
  blockPutSchema,
  contactSchema,
  documentSchema,
  entryCreateSchema,
  metricPutSchema,
  reminderCreateSchema,
  taskCreateSchema,
  taskUpdateSchema,
  topicCreateSchema,
  topicUpdateSchema,
} from "@aissistance/core";
import { getPlaybook } from "@aissistance/playbooks";
import { z } from "zod";
import type { Tx } from "../db/client";
import type { Actor } from "../repo/actor";
import * as blocks from "../repo/blocks";
import * as entries from "../repo/entries";
import { importRows, importSchema } from "../repo/import";
import * as metricsRepo from "../repo/metrics";
import * as ref from "../repo/reference";
import * as reminders from "../repo/reminders";
import * as tasks from "../repo/tasks";
import * as topics from "../repo/topics";

type Params = Record<string, string>;

export type Operation = {
  scope: Scope;
  /** Validates the request body. */
  body: z.ZodTypeAny;
  /** Human summary shown in the proposals inbox. */
  summary: (body: Record<string, unknown>, params: Params) => string;
  apply: (tx: Tx, actor: Actor, params: Params, body: never) => Promise<unknown>;
  /** HTTP status on success. */
  status?: number;
  /** When true for a body, the request runs directly even for propose tokens (dry runs). */
  directIf?: (body: Record<string, unknown>) => boolean;
};

const empty = z.object({}).strict();

/** Rejects playbook slugs that do not exist. */
const knownPlaybook = (b: { playbook_slug?: string | null }, ctx: z.RefinementCtx) => {
  if (b.playbook_slug && !getPlaybook(b.playbook_slug)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["playbook_slug"],
      message: "Unknown playbook. GET /playbooks lists them.",
    });
  }
};
export const topicCreateBody = topicCreateSchema.superRefine(knownPlaybook);
export const topicUpdateBody = topicUpdateSchema.superRefine(knownPlaybook);

/** One metric, or { metrics: [...] } for several. */
const metricsBody = z.preprocess(
  (v) => (v && typeof v === "object" && !("metrics" in v) ? { metrics: [v] } : v),
  z.object({ metrics: z.array(metricPutSchema).min(1).max(100) }),
);
const linkContactBody = z.object({ contact_id: z.string().uuid() });

function op<S extends z.ZodTypeAny>(def: {
  scope: Scope;
  body: S;
  summary: (body: z.infer<S>, params: Params) => string;
  apply: (tx: Tx, actor: Actor, params: Params, body: z.infer<S>) => Promise<unknown>;
  status?: number;
  directIf?: (body: z.infer<S>) => boolean;
}): Operation {
  return def as unknown as Operation;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export const operations = {
  "topic.create": op({
    scope: "topics:write",
    body: topicCreateBody,
    summary: (b) => `Crear tema "${b.title}" en ${b.area}`,
    apply: (tx, a, _p, b) => topics.createTopic(tx, a, b),
    status: 201,
  }),
  "topic.update": op({
    scope: "topics:write",
    body: topicUpdateBody,
    summary: (b, p) => `Editar tema ${p.id}: ${Object.keys(b).join(", ")}`,
    apply: (tx, a, p, b) => topics.updateTopic(tx, a, str(p.id), b),
  }),
  "topic.delete": op({
    scope: "topics:write",
    body: empty,
    summary: (_b, p) => `Eliminar tema ${p.id}`,
    apply: async (tx, a, p) => {
      await topics.deleteTopic(tx, a, str(p.id));
      return { deleted: true };
    },
  }),
  "task.create": op({
    scope: "tasks:write",
    body: taskCreateSchema,
    summary: (b) => `Agregar tarea "${b.title}"`,
    apply: (tx, a, p, b) => tasks.createTask(tx, a, str(p.id), b),
    status: 201,
  }),
  "task.update": op({
    scope: "tasks:write",
    body: taskUpdateSchema,
    summary: (b, p) => `Editar tarea ${p.id}: ${Object.keys(b).join(", ")}`,
    apply: (tx, a, p, b) => tasks.updateTask(tx, a, str(p.id), b),
  }),
  "task.delete": op({
    scope: "tasks:write",
    body: empty,
    summary: (_b, p) => `Eliminar tarea ${p.id}`,
    apply: async (tx, a, p) => {
      await tasks.deleteTask(tx, a, str(p.id));
      return { deleted: true };
    },
  }),
  "entry.create": op({
    scope: "entries:write",
    body: entryCreateSchema,
    summary: (b) => `Registrar: ${b.summary.slice(0, 120)}`,
    apply: (tx, a, p, b) => entries.createEntry(tx, a, str(p.id), b),
    status: 201,
  }),
  "account.create": op({
    scope: "reference:write",
    body: accountSchema,
    summary: (b) => `Agregar cuenta ${b.provider} (${b.status})`,
    apply: (tx, a, _p, b) => ref.upsertAccount(tx, a, b),
    status: 201,
  }),
  "account.update": op({
    scope: "reference:write",
    body: accountSchema,
    summary: (b) => `Editar cuenta ${b.provider}`,
    apply: (tx, a, p, b) => ref.upsertAccount(tx, a, b, str(p.id)),
  }),
  "contact.create": op({
    scope: "reference:write",
    body: contactSchema,
    summary: (b) => `Agregar contacto ${b.name}`,
    apply: (tx, a, _p, b) => ref.upsertContact(tx, a, b),
    status: 201,
  }),
  "contact.update": op({
    scope: "reference:write",
    body: contactSchema,
    summary: (b) => `Editar contacto ${b.name}`,
    apply: (tx, a, p, b) => ref.upsertContact(tx, a, b, str(p.id)),
  }),
  "topic.link_contact": op({
    scope: "reference:write",
    body: linkContactBody,
    summary: (b, p) => `Vincular contacto ${b.contact_id} al tema ${p.id}`,
    apply: async (tx, a, p, b) => {
      await ref.linkContact(tx, a, str(p.id), b.contact_id);
      return { linked: true };
    },
  }),
  "document.create": op({
    scope: "reference:write",
    body: documentSchema,
    summary: (b) => `Agregar documento ${b.title}`,
    apply: (tx, a, p, b) => ref.createDocument(tx, a, str(p.id), b),
    status: 201,
  }),
  "block.put": op({
    scope: "blocks:write",
    body: blockPutSchema,
    summary: (b, p) => `Completar bloque "${b.title ?? p.key}" (${b.type})`,
    apply: (tx, a, p, b) => blocks.putBlock(tx, a, str(p.id), str(p.key), b),
  }),
  "block.delete": op({
    scope: "blocks:write",
    body: empty,
    summary: (_b, p) => `Quitar bloque ${p.key}`,
    apply: async (tx, a, p) => {
      await blocks.deleteBlock(tx, a, str(p.id), str(p.key));
      return { deleted: true };
    },
  }),
  "block.choose": op({
    scope: "blocks:write",
    body: blockChooseSchema,
    summary: (b, p) => `Elegir la opción ${b.item_key} en ${p.key}`,
    apply: (tx, a, p, b) => blocks.chooseOption(tx, a, str(p.id), str(p.key), b.item_key),
  }),
  "reminder.create": op({
    scope: "reminders:write",
    body: reminderCreateSchema,
    summary: (b) =>
      b.lead_days !== undefined
        ? `Avisar ${b.lead_days} días antes`
        : `Avisar el ${(b.remind_at as Date).toISOString().slice(0, 16).replace("T", " ")} UTC`,
    apply: (tx, a, _p, b) => reminders.createReminder(tx, a, b),
    status: 201,
  }),
  "reminder.delete": op({
    scope: "reminders:write",
    body: empty,
    summary: (_b, p) => `Quitar aviso ${p.id}`,
    apply: async (tx, a, p) => {
      await reminders.deleteReminder(tx, a, str(p.id));
      return { deleted: true };
    },
  }),
  "metric.put": op({
    scope: "metrics:write",
    body: metricsBody,
    summary: (b) => {
      const items = b.metrics as { label: string; period: string }[];
      return `Cargar ${items.length} métrica(s): ${items
        .slice(0, 3)
        .map((m) => `${m.label} ${m.period}`)
        .join(", ")}`;
    },
    apply: (tx, a, _p, b) => metricsRepo.putMetrics(tx, a, b.metrics),
  }),
  import: op({
    scope: "topics:write",
    body: importSchema,
    summary: (b) => `Importar ${b.topics.length} temas`,
    apply: (tx, a, _p, b) => importRows(tx, a, b),
    directIf: (b) => b.dry_run,
  }),
} satisfies Record<string, Operation>;

export type OperationName = keyof typeof operations;

export function getOperation(name: string): Operation | undefined {
  return (operations as Record<string, Operation>)[name];
}
