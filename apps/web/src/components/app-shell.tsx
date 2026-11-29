import { logoutAction } from "@/app/login/actions";
import { m } from "@/i18n";
import Link from "next/link";
import type { ReactNode } from "react";

export function AppShell({ children, email }: { children: ReactNode; email: string }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="font-semibold">
            {m.app.name}
          </Link>
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="hidden sm:inline">{email}</span>
            <form action={logoutAction}>
              <button type="submit" className="underline">
                {m.nav.logout}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
