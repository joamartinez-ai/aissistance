import { TopicList } from "@/components/topic-list";
import { Card, Empty, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { dueLabel, formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { areas } from "@/server/db/schema";
import { listRecentEntries } from "@/server/repo/entries";
import { listExpiringDocuments } from "@/server/repo/reference";
import { listOpenDatedTasks } from "@/server/repo/tasks";
import { listTopics } from "@/server/repo/topics";
import { DUE_SOON_DAYS, dashboardBuckets } from "@aissistance/core";
import { asc } from "drizzle-orm";
import Link from "next/link";

export default async function HomePage() {
  const user = await requireUser();
  const tz = user.timezone;
  const since = new Date(Date.now() - 30 * 86_400_000);
  const horizon = new Date(Date.now() + DUE_SOON_DAYS * 86_400_000);
  const data = await withUser(user.id, async (tx) => ({
    areas: await tx.select().from(areas).orderBy(asc(areas.sortOrder)),
    topics: await listTopics(tx),
    recent: await listRecentEntries(tx, since),
    tasks: await listOpenDatedTasks(tx),
    docs: await listExpiringDocuments(tx),
  }));
  const { overdue, dueSoon } = dashboardBuckets(data.topics);
  const topicById = new Map(data.topics.map((t) => [t.id, t]));
  const tasksDue = data.tasks.filter((t) => t.dueAt && t.dueAt <= horizon);
  const docsExpiring = data.docs.filter((d) => d.expiresAt && d.expiresAt <= horizon);
  const activeByArea = new Map<string, number>();
  for (const t of data.topics) {
    if (t.status === "active") activeByArea.set(t.areaId, (activeByArea.get(t.areaId) ?? 0) + 1);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          {m.home.greeting}
          {user.name ? `, ${user.name}` : ""}
        </h1>
        <Link
          href="/topics/new"
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink"
        >
          {m.home.newTopic}
        </Link>
      </div>

      <SectionTitle>{m.home.overdue}</SectionTitle>
      {overdue.length ? (
        <TopicList topics={overdue} showArea tz={tz} />
      ) : (
        <Empty>{m.home.nothingOverdue}</Empty>
      )}

      <SectionTitle>{m.home.dueSoon}</SectionTitle>
      {dueSoon.length ? (
        <TopicList topics={dueSoon} showArea tz={tz} />
      ) : (
        <Empty>{m.home.nothingDue}</Empty>
      )}

      {tasksDue.length > 0 && (
        <>
          <SectionTitle>{m.home.tasksDue}</SectionTitle>
          <ul className="space-y-2">
            {tasksDue.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                <Link href={`/topics/${t.topicId}`} className="hover:underline">
                  {t.title}
                  <span className="text-muted"> · {topicById.get(t.topicId)?.title}</span>
                </Link>
                <span className="text-muted">{dueLabel(t.dueAt, new Date(), tz)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {docsExpiring.length > 0 && (
        <>
          <SectionTitle>{m.home.expiring}</SectionTitle>
          <ul className="space-y-2">
            {docsExpiring.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                <Link href={`/topics/${d.topicId}`} className="hover:underline">
                  {d.title}
                </Link>
                <span className="text-muted">{dueLabel(d.expiresAt, new Date(), tz)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>{m.home.recentlyDone}</SectionTitle>
      {data.recent.length ? (
        <ul className="space-y-2">
          {data.recent.slice(0, 8).map((e) => (
            <li key={e.id} className="text-sm">
              <span className="text-muted">{formatDate(e.occurredAt, tz)} · </span>
              <Link href={`/topics/${e.topicId}`} className="hover:underline">
                {topicById.get(e.topicId)?.title}
              </Link>
              <span>: {e.summary}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{m.home.nothingDone}</Empty>
      )}

      <SectionTitle>{m.home.yourAreas}</SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {data.areas.map((a) => (
          <Link key={a.id} href={`/areas/${a.slug}`}>
            <Card className="transition hover:border-accent">
              <p className="font-medium">{m.areas[a.slug as keyof typeof m.areas] ?? a.slug}</p>
              <p className="text-xs text-muted">
                {m.home.activeTopics(activeByArea.get(a.id) ?? 0)}
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
