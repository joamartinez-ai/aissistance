import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { type OperationName, operations } from "./operations";

// Adds .openapi() to every Zod schema, including those already defined in @aissistance/core.
extendZodWithOpenApi(z);

type Route = {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  summary: string;
  description?: string;
  operation?: OperationName;
  query?: Record<string, string>;
};

/** Every public endpoint. Write routes take their body schema from the operation registry. */
export const ROUTES: Route[] = [
  {
    method: "get",
    path: "/me/context",
    summary:
      "Everything an agent needs to orient itself: areas, due topics, open tasks, pending proposals",
  },
  { method: "get", path: "/areas", summary: "List areas" },
  {
    method: "get",
    path: "/topics",
    summary: "List topics",
    query: {
      area: "health | paperwork | finance | home | vehicles | pets",
      status: "active | paused | done | archived",
      tag: "Filter by tag",
      q: "Search title and tags",
      include_archived: "true to include archived topics",
    },
  },
  { method: "post", path: "/topics", summary: "Create a topic", operation: "topic.create" },
  {
    method: "get",
    path: "/topics/{id}",
    summary: "Get a topic with tasks, recent entries, contacts and documents",
  },
  { method: "patch", path: "/topics/{id}", summary: "Update a topic", operation: "topic.update" },
  { method: "delete", path: "/topics/{id}", summary: "Delete a topic", operation: "topic.delete" },
  { method: "get", path: "/topics/{id}/tasks", summary: "List a topic's tasks" },
  { method: "post", path: "/topics/{id}/tasks", summary: "Add a task", operation: "task.create" },
  { method: "patch", path: "/tasks/{id}", summary: "Update a task", operation: "task.update" },
  { method: "delete", path: "/tasks/{id}", summary: "Delete a task", operation: "task.delete" },
  { method: "get", path: "/topics/{id}/entries", summary: "List a topic's entries, newest first" },
  {
    method: "post",
    path: "/topics/{id}/entries",
    summary: "Record something that happened",
    description:
      "Set completes_cycle to mark the topic as done for this cycle (updates last done and next due).",
    operation: "entry.create",
  },
  { method: "get", path: "/topics/{id}/contacts", summary: "List contacts linked to a topic" },
  {
    method: "post",
    path: "/topics/{id}/contacts",
    summary: "Link a contact to a topic",
    operation: "topic.link_contact",
  },
  { method: "get", path: "/topics/{id}/documents", summary: "List document links" },
  {
    method: "post",
    path: "/topics/{id}/documents",
    summary: "Add a document link",
    operation: "document.create",
  },
  { method: "get", path: "/topics/{id}/blocks", summary: "List a topic's blocks" },
  {
    method: "put",
    path: "/topics/{id}/blocks/{key}",
    summary: "Create or replace a block (provider card, options, action buttons, appointment...)",
    description:
      "type is one of provider_card, options_list, action_buttons, appointment, requirements, steps, key_facts, note. data is validated against the type.",
    operation: "block.put",
  },
  {
    method: "delete",
    path: "/topics/{id}/blocks/{key}",
    summary: "Remove a block",
    operation: "block.delete",
  },
  {
    method: "post",
    path: "/topics/{id}/blocks/{key}/choose",
    summary: "Choose an option in an options_list block (saves its provider as a contact)",
    operation: "block.choose",
  },
  { method: "get", path: "/reminders", summary: "List reminders" },
  {
    method: "post",
    path: "/reminders",
    summary: "Add a reminder to a topic or task",
    description:
      "Give topic_id or task_id, and lead_days (days before the due date, sent at the user's notify hour) or remind_at (a fixed moment). Topics and tasks without lead_days reminders use the user's defaults. channels defaults to the user's channels.",
    operation: "reminder.create",
  },
  {
    method: "delete",
    path: "/reminders/{id}",
    summary: "Remove a reminder",
    operation: "reminder.delete",
  },
  {
    method: "get",
    path: "/playbooks",
    summary: "List playbooks: how to handle each kind of topic (blocks, fields, metrics)",
  },
  {
    method: "get",
    path: "/playbooks/{slug}",
    summary: "Get a playbook with its instructions for agents",
  },
  { method: "get", path: "/metrics", summary: "List metrics (filter with ?key= and ?topic_id=)" },
  {
    method: "post",
    path: "/metrics",
    summary: "Save monthly metrics such as spend.total for 2026-11",
    description:
      "Send one metric or { metrics: [...] }. The same key and period replaces the previous value.",
    operation: "metric.put",
  },
  { method: "get", path: "/accounts", summary: "List accounts (never secrets)" },
  { method: "post", path: "/accounts", summary: "Add an account", operation: "account.create" },
  {
    method: "patch",
    path: "/accounts/{id}",
    summary: "Update an account",
    operation: "account.update",
  },
  { method: "get", path: "/contacts", summary: "List contacts" },
  { method: "post", path: "/contacts", summary: "Add a contact", operation: "contact.create" },
  {
    method: "patch",
    path: "/contacts/{id}",
    summary: "Update a contact",
    operation: "contact.update",
  },
  {
    method: "post",
    path: "/import",
    summary: "Bulk import topics, contacts and accounts (initial Google Sheets import)",
    description:
      "Existing items with the same name are skipped. dry_run returns the report without saving.",
    operation: "import",
  },
  { method: "get", path: "/proposals/{id}", summary: "Check the status of a proposed change" },
];

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
});

let cached: unknown;

export function openApiDocument(serverUrl: string) {
  if (cached) return cached;
  const registry = new OpenAPIRegistry();
  registry.registerComponent("securitySchemes", "agentToken", {
    type: "http",
    scheme: "bearer",
    description: "An agent token created in Settings (aiss_...).",
  });
  for (const r of ROUTES) {
    const op = r.operation ? operations[r.operation] : undefined;
    const pathParams = [...r.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string);
    const meta = z.object({
      reason: z
        .string()
        .max(500)
        .optional()
        .describe("Why the agent made this change (shown in the timeline)"),
      source_url: z.string().url().optional().describe("Where the information came from"),
    });
    registry.registerPath({
      method: r.method,
      path: r.path,
      summary: r.summary,
      description: [
        r.description,
        op
          ? `Scope: \`${op.scope}\`. Tokens in propose mode get 202 with a proposal instead of the result.`
          : "Scope: `read`.",
      ]
        .filter(Boolean)
        .join("\n\n"),
      security: [{ agentToken: [] }],
      request: {
        params: pathParams.length
          ? z.object(
              Object.fromEntries(
                pathParams.map((p) => [p, p === "id" ? z.string().uuid() : z.string()]),
              ),
            )
          : undefined,
        query: r.query
          ? z.object(
              Object.fromEntries(
                Object.entries(r.query).map(([k, d]) => [k, z.string().optional().describe(d)]),
              ),
            )
          : undefined,
        headers: op
          ? z.object({
              "Idempotency-Key": z
                .string()
                .optional()
                .describe("Retries with the same key return the first result"),
            })
          : undefined,
        body:
          op && r.method !== "delete"
            ? {
                content: {
                  "application/json": {
                    schema: op.body instanceof z.ZodObject ? op.body.merge(meta) : op.body,
                  },
                },
              }
            : undefined,
      },
      responses: {
        [op?.status ?? 200]: {
          description: "Success",
          content: { "application/json": { schema: z.unknown() } },
        },
        ...(op ? { 202: { description: "Proposal created (propose mode)" } } : {}),
        401: {
          description: "Missing or invalid token",
          content: { "application/json": { schema: errorSchema } },
        },
        403: {
          description: "Missing scope",
          content: { "application/json": { schema: errorSchema } },
        },
        404: { description: "Not found", content: { "application/json": { schema: errorSchema } } },
        ...(op
          ? {
              409: { description: "Idempotency-Key reused with a different request" },
              422: {
                description: "Validation error",
                content: { "application/json": { schema: errorSchema } },
              },
              429: { description: "Rate limited" },
            }
          : {}),
      },
    });
  }
  const generator = new OpenApiGeneratorV31(registry.definitions);
  cached = generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "aissistance agent API",
      version: "1.0.0",
      description:
        "REST API for AI agents to record topics, tasks, entries and reference data. Every write is logged with the token that made it.",
    },
    servers: [{ url: `${serverUrl}/api/v1` }],
  });
  return cached;
}
