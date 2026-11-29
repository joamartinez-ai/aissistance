import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { countPendingProposals } from "@/server/repo/proposals";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const pending = await withUser(user.id, (tx) => countPendingProposals(tx));
  return (
    <AppShell email={user.email} pending={pending}>
      {children}
    </AppShell>
  );
}
