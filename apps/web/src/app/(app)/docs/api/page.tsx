import { Card, SectionTitle } from "@/components/ui";
import { ROUTES } from "@/server/api/openapi";
import { operations } from "@/server/api/operations";
import Link from "next/link";

const methodTone: Record<string, string> = {
  get: "bg-ok/10 text-ok",
  post: "bg-accent/10 text-accent",
  patch: "bg-warn/10 text-warn",
  put: "bg-warn/10 text-warn",
  delete: "bg-danger/10 text-danger",
};

/** Human-readable API reference. Agents should read /api/v1/openapi.json. */
export default function ApiDocsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Agent API</h1>
      <p className="mt-2 text-sm text-muted">
        Base URL <code>/api/v1</code>. Send <code>Authorization: Bearer aiss_…</code> with a token
        from{" "}
        <Link href="/settings" className="underline">
          Ajustes
        </Link>
        . Machine-readable spec:{" "}
        <a href="/api/v1/openapi.json" className="underline">
          openapi.json
        </a>
        .
      </p>
      <p className="mt-2 text-sm text-muted">
        New here? Read the{" "}
        <a
          href="https://github.com/joamartinez-ai/aissistance/blob/main/docs/agents.md"
          className="underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          agent quickstart
        </a>{" "}
        and start every session with <code>GET /me/context</code>. Topics with a{" "}
        <code>playbook_slug</code> follow <code>GET /playbooks/&#123;slug&#125;</code>.
      </p>
      <Card className="mt-4 text-sm">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Writes accept optional <code>reason</code> and <code>source_url</code> fields; both show
            in the timeline.
          </li>
          <li>
            Send an <code>Idempotency-Key</code> header on writes; a retry with the same key returns
            the first result.
          </li>
          <li>
            Tokens in <em>propose</em> mode get <code>202</code> with a proposal. Poll{" "}
            <code>GET /proposals/&#123;id&#125;</code> until it is approved or rejected.
          </li>
          <li>
            Dates accept <code>2026-12-10</code> or full ISO timestamps. Never send passwords.
          </li>
        </ul>
      </Card>
      <SectionTitle>Endpoints</SectionTitle>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {ROUTES.map((r) => {
          const op = r.operation ? operations[r.operation] : undefined;
          return (
            <li
              key={`${r.method} ${r.path}`}
              className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm"
            >
              <span
                className={`w-16 rounded px-2 py-0.5 text-center text-xs font-semibold uppercase ${methodTone[r.method]}`}
              >
                {r.method}
              </span>
              <code className="font-medium">{r.path}</code>
              <span className="text-muted">{r.summary}</span>
              <code className="ml-auto text-xs text-muted">{op ? op.scope : "read"}</code>
            </li>
          );
        })}
      </ul>
    </>
  );
}
