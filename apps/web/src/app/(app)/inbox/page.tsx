import { decideProposalAction } from "@/app/(app)/settings-actions";
import { Badge, Card, Empty, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { formatDateTime } from "@/lib/format";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { listProposals } from "@/server/repo/proposals";

export default async function InboxPage() {
  const user = await requireUser();
  const tz = user.timezone;
  const { pending, approved, failed, rejected } = await withUser(user.id, async (tx) => ({
    pending: await listProposals(tx, "pending"),
    approved: await listProposals(tx, "approved"),
    failed: await listProposals(tx, "failed"),
    rejected: await listProposals(tx, "rejected"),
  }));
  const decided = [...approved, ...failed, ...rejected]
    .sort((a, b) => (b.proposal.decidedAt?.getTime() ?? 0) - (a.proposal.decidedAt?.getTime() ?? 0))
    .slice(0, 20);
  const tone = { approved: "ok", rejected: "neutral", failed: "danger", pending: "warn" } as const;

  return (
    <>
      <h1 className="text-2xl font-semibold">{m.inbox.title}</h1>
      <p className="mt-1 text-sm text-muted">{m.inbox.intro}</p>
      <div className="mt-6 space-y-3">
        {pending.length === 0 && <Empty>{m.inbox.empty}</Empty>}
        {pending.map(({ proposal: p, tokenName }) => (
          <Card key={p.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{p.summary}</p>
                <p className="text-xs text-muted">
                  {m.inbox.from} 🤖 {tokenName} · {formatDateTime(p.createdAt, tz)}
                </p>
                {p.reason && <p className="mt-1 text-sm italic">{p.reason}</p>}
                {p.sourceUrl && (
                  <a
                    href={p.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-xs text-accent underline"
                  >
                    {new URL(p.sourceUrl).hostname}
                  </a>
                )}
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer text-muted">{m.inbox.details}</summary>
                  <pre className="mt-1 overflow-x-auto rounded bg-line/40 p-2">
                    {JSON.stringify(p.payload.body, null, 2)}
                  </pre>
                </details>
              </div>
              <div className="flex gap-2">
                <form action={decideProposalAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="decision" value="approve" />
                  <button
                    type="submit"
                    className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink"
                  >
                    {m.inbox.approve}
                  </button>
                </form>
                <form action={decideProposalAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="decision" value="reject" />
                  <button
                    type="submit"
                    className="rounded-lg border border-line px-3 py-1.5 text-sm"
                  >
                    {m.inbox.reject}
                  </button>
                </form>
              </div>
            </div>
          </Card>
        ))}
      </div>
      {decided.length > 0 && (
        <>
          <SectionTitle>{m.inbox.recent}</SectionTitle>
          <ul className="space-y-2 text-sm">
            {decided.map(({ proposal: p, tokenName }) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2">
                <Badge tone={tone[p.status as keyof typeof tone] ?? "neutral"}>
                  {m.inbox.statuses[p.status as keyof typeof m.inbox.statuses]}
                </Badge>
                <span>{p.summary}</span>
                <span className="text-xs text-muted">· 🤖 {tokenName}</span>
                {p.error && <span className="text-xs text-danger">· {p.error}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
