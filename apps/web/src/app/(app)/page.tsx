import { setTaskStatusAction } from "@/app/(app)/actions";
import { CheckButton } from "@/components/done-button";
import {
  AmountsCard,
  CardChargesList,
  HomeTopicList,
  StatTiles,
  WeeklyChart,
} from "@/components/home";
import { Card, Empty, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { dayKey, dueLabel, formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { areas } from "@/server/db/schema";
import { listRecentEntries } from "@/server/repo/entries";
import { listExpiringDocuments } from "@/server/repo/reference";
import { listOpenDatedTasks } from "@/server/repo/tasks";
import { listTopics } from "@/server/repo/topics";
import {
  DUE_SOON_DAYS,
  HOME_SECTIONS,
  cardCharges,
  homeBoard,
  isAutomatic,
  weeklyLoad,
} from "@aissistance/core";
import { asc } from "drizzle-orm";
import Link from "next/link";

export default async function HomePage() {
  const user = await requireUser();
  const tz = user.timezone;
  const now = new Date();
  const since = new Date(now.getTime() - 31 * 86_400_000);
  const horizon = new Date(now.getTime() + DUE_SOON_DAYS * 86_400_000);
  const weekEnd = new Date(now.getTime() + 7 * 86_400_000);
  const data = await withUser(user.id, async (tx) => ({
    areas: await tx.select().from(areas).orderBy(asc(areas.sortOrder)),
    topics: await listTopics(tx),
    recent: await listRecentEntries(tx, since),
    tasks: await listOpenDatedTasks(tx),
    docs: await listExpiringDocuments(tx),
  }));
  const board = homeBoard(data.topics, now);
  const topicById = new Map(data.topics.map((t) => [t.id, t]));
  const tasksDue = data.tasks.filter((t) => t.dueAt && t.dueAt <= horizon);
  const docsExpiring = data.docs.filter((d) => d.expiresAt && d.expiresAt <= horizon);
  const activeByArea = new Map<string, number>();
  for (const t of data.topics) {
    if (t.status === "active") activeByArea.set(t.areaId, (activeByArea.get(t.areaId) ?? 0) + 1);
  }

  const upcoming = HOME_SECTIONS.flatMap((s) => board.sections[s]);
  const autoCount = board.sections.automatic.length;
  const thisWeek = upcoming.filter((t) => t.nextDueAt && t.nextDueAt <= weekEnd).length;
  const monthStart = new Date(`${dayKey(now, tz).slice(0, 7)}-01T00:00:00Z`);
  const doneThisMonth = data.recent.filter(
    (e) => e.completesCycle && e.occurredAt >= monthStart,
  ).length;
  const weeks = weeklyLoad(
    [
      ...upcoming.map((t) => ({ dueAt: t.nextDueAt as Date, automatic: isAutomatic(t) })),
      ...tasksDue.map((t) => ({ dueAt: t.dueAt as Date, automatic: false })),
    ],
    // The user's local day, as a UTC date, so weeks start on their "today".
    new Date(`${dayKey(now, tz)}T12:00:00Z`),
  );
  const payments = [...board.sections.payments, ...board.sections.automatic];
  const cards = [...cardCharges(data.topics)];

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

      <div className="mt-6 space-y-3">
        <StatTiles
          stats={[
            { label: m.home.stats.overdue, value: board.overdue.length, tone: "danger" },
            { label: m.home.stats.week, value: thisWeek },
            {
              label: m.home.stats.month,
              value: upcoming.length,
              note: autoCount ? m.home.stats.automatic(autoCount) : undefined,
            },
            { label: m.home.stats.doneMonth, value: doneThisMonth },
          ]}
        />
        <div className="grid gap-3 lg:grid-cols-2">
          <WeeklyChart weeks={weeks} />
          <AmountsCard topics={payments} />
        </div>
      </div>

      {board.overdue.length > 0 && (
        <>
          <SectionTitle>{m.home.overdue}</SectionTitle>
          <HomeTopicList topics={board.overdue} tz={tz} />
        </>
      )}

      {HOME_SECTIONS.map((s) => {
        const items = board.sections[s];
        const confirm = s === "automatic" ? board.toConfirm : [];
        if (!items.length && !confirm.length && s === "other") return null;
        return (
          <section key={s}>
            <SectionTitle>{m.home.sections[s]}</SectionTitle>
            {confirm.length > 0 && (
              <div className="mb-3">
                <p className="mb-2 text-xs text-muted">{m.home.toConfirm}</p>
                <HomeTopicList topics={confirm} tz={tz} muted />
              </div>
            )}
            {items.length ? (
              <HomeTopicList topics={items} tz={tz} muted={s === "automatic"} />
            ) : (
              !confirm.length && <Empty>{m.home.sectionEmpty}</Empty>
            )}
          </section>
        );
      })}

      {cards.length > 0 && (
        <>
          <SectionTitle>{m.home.cardCharges}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {cards.map(([card, charges]) => (
              <Card key={card}>
                <p className="mb-2 text-sm font-medium">
                  {card ? m.payment.chargesTitle(card) : m.payment.noCard}
                </p>
                <CardChargesList charges={charges} tz={tz} />
              </Card>
            ))}
          </div>
        </>
      )}

      {tasksDue.length > 0 && (
        <>
          <SectionTitle>{m.home.tasksDue}</SectionTitle>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {tasksDue.map((t) => (
              <li key={t.id} className="flex items-center gap-1 pr-4 pl-1 text-sm">
                <CheckButton
                  label={`${m.home.done}: ${t.title}`}
                  action={setTaskStatusAction}
                  fields={{ id: t.id, status: "done" }}
                />
                <Link
                  href={`/topics/${t.topicId}`}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 py-3 hover:underline"
                >
                  <span className="truncate">
                    {t.title}
                    <span className="text-muted"> · {topicById.get(t.topicId)?.title}</span>
                  </span>
                  <span className="shrink-0 text-muted">{dueLabel(t.dueAt, now, tz)}</span>
                </Link>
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
                <span className="text-muted">{dueLabel(d.expiresAt, now, tz)}</span>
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
