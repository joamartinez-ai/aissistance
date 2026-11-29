import { deleteAccountAction } from "@/app/(app)/actions";
import { ConfirmButton } from "@/components/action-form";
import { AccountForm } from "@/components/reference-forms";
import { Badge, Card, Empty, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { listAccounts } from "@/server/repo/reference";

export default async function AccountsPage() {
  const user = await requireUser();
  const rows = await withUser(user.id, (tx) => listAccounts(tx));
  const tone = { exists: "ok", needed: "warn", pending: "accent" } as const;
  return (
    <>
      <h1 className="text-2xl font-semibold">{m.accounts.title}</h1>
      <p className="mt-1 text-sm text-muted">{m.accounts.intro}</p>
      <SectionTitle>{m.accounts.new}</SectionTitle>
      <Card>
        <AccountForm />
      </Card>
      <SectionTitle>{m.accounts.title}</SectionTitle>
      {rows.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {a.url ? (
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="underline"
                    >
                      {a.provider}
                    </a>
                  ) : (
                    a.provider
                  )}
                </p>
                <p className="text-xs text-muted">
                  {a.usernameHint ?? ""}
                  {a.notes ? ` · ${a.notes}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={tone[a.status as keyof typeof tone] ?? "neutral"}>
                  {m.accounts.statuses[a.status as keyof typeof m.accounts.statuses]}
                </Badge>
                <form action={deleteAccountAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <ConfirmButton message={m.common.confirmDelete}>{m.common.delete}</ConfirmButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{m.accounts.empty}</Empty>
      )}
    </>
  );
}
