import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui";
import { m } from "@/i18n";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { areas } from "@/server/db/schema";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser();
  const rows = await withUser(user.id, (tx) =>
    tx.select().from(areas).orderBy(asc(areas.sortOrder)),
  );
  return (
    <AppShell email={user.email}>
      <h1 className="text-2xl font-semibold">
        {m.home.greeting}
        {user.name ? `, ${user.name}` : ""}
      </h1>
      <h2 className="mt-6 mb-3 text-sm font-medium text-muted">{m.home.yourAreas}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map((a) => (
          <Card key={a.id}>
            <span className="font-medium">{m.areas[a.slug as keyof typeof m.areas] ?? a.slug}</span>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
