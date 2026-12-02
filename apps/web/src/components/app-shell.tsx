import { logoutAction } from "@/app/login/actions";
import { m } from "@/i18n";
import Link from "next/link";
import type { ReactNode } from "react";
import { AreaTabs } from "./area-tabs";

const links = [
  { href: "/accounts", label: m.nav.accounts },
  { href: "/contacts", label: m.nav.contacts },
  { href: "/search", label: m.nav.search },
  { href: "/settings", label: m.nav.settings },
];

export function AppShell({
  children,
  email,
  pending = 0,
}: { children: ReactNode; email: string; pending?: number }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex min-w-0 items-center gap-5">
            <Link href="/" className="font-semibold">
              {m.app.name}
            </Link>
            <nav className="flex gap-4 overflow-x-auto text-sm text-muted">
              <Link href="/inbox" className="whitespace-nowrap hover:text-ink">
                {m.nav.inbox}
                {pending > 0 && (
                  <span className="ml-1 rounded-full bg-accent px-1.5 text-xs text-accent-ink">
                    {pending}
                  </span>
                )}
              </Link>
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="whitespace-nowrap hover:text-ink">
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="hidden md:inline">{email}</span>
            <form action={logoutAction}>
              <button type="submit" className="underline">
                {m.nav.logout}
              </button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4">
          <AreaTabs />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
