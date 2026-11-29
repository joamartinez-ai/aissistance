import { deleteContactAction } from "@/app/(app)/actions";
import { ConfirmButton } from "@/components/action-form";
import { ContactForm } from "@/components/reference-forms";
import { Card, Empty, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { listContacts } from "@/server/repo/reference";

export default async function ContactsPage() {
  const user = await requireUser();
  const rows = await withUser(user.id, (tx) => listContacts(tx));
  return (
    <>
      <h1 className="text-2xl font-semibold">{m.contacts.title}</h1>
      <p className="mt-1 text-sm text-muted">{m.contacts.intro}</p>
      <SectionTitle>{m.contacts.new}</SectionTitle>
      <Card>
        <ContactForm />
      </Card>
      <SectionTitle>{m.contacts.title}</SectionTitle>
      {rows.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-muted">
                  {[c.specialty, c.address, c.phone, c.email].filter(Boolean).join(" · ")}
                </p>
                {c.url && (
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-xs text-accent underline"
                  >
                    {new URL(c.url).hostname}
                  </a>
                )}
              </div>
              <form action={deleteContactAction}>
                <input type="hidden" name="id" value={c.id} />
                <ConfirmButton message={m.common.confirmDelete}>{m.common.delete}</ConfirmButton>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{m.contacts.empty}</Empty>
      )}
    </>
  );
}
