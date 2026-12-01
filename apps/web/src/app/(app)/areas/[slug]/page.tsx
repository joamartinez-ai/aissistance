import { AmountsToggle } from "@/components/amounts-toggle";
import {
  AlertsCard,
  CreditCard,
  FixedCard,
  MarginCard,
  MonthChart,
} from "@/components/finance-dashboard";
import { MetricCards } from "@/components/metric-cards";
import { TopicList } from "@/components/topic-list";
import { Empty } from "@/components/ui";
import { m } from "@/i18n";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { listMetrics, metricSeries } from "@/server/repo/metrics";
import { listTags, listTopics } from "@/server/repo/topics";
import {
  AREA_SLUGS,
  type AreaSlug,
  TOPIC_STATUSES,
  cardSummaries,
  financeAlerts,
  fixedExpenses,
  monthlyComparison,
  periodOf,
  sortByUrgency,
} from "@aissistance/core";
import Link from "next/link";
import { notFound } from "next/navigation";

type Params = Promise<{ slug: string }>;
type Search = Promise<{ status?: string; tag?: string }>;

export default async function AreaPage({
  params,
  searchParams,
}: { params: Params; searchParams: Search }) {
  const { slug } = await params;
  const { status, tag } = await searchParams;
  if (!AREA_SLUGS.includes(slug as AreaSlug)) notFound();
  const area = slug as AreaSlug;
  const user = await requireUser();
  const validStatus = TOPIC_STATUSES.includes(status as never) ? status : undefined;
  const { topics, tags, metrics, allTopics, rows } = await withUser(user.id, async (tx) => ({
    topics: await listTopics(tx, { area, status: validStatus, tag }),
    tags: await listTags(tx),
    metrics: area === "finance" ? await metricSeries(tx) : [],
    allTopics: area === "finance" ? await listTopics(tx) : [],
    rows: area === "finance" ? await listMetrics(tx) : [],
  }));
  const finance = area === "finance" ? financeBoard(allTopics, rows, user.timezone) : null;
  const chip = (label: string, href: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      className={`rounded-full border px-3 py-1 text-xs ${active ? "border-accent bg-accent/10 text-accent" : "border-line text-muted"}`}
    >
      {label}
    </Link>
  );
  const q = (s?: string, t?: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (t) p.set("tag", t);
    const str = p.toString();
    return `/areas/${area}${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{m.areas[area]}</h1>
        <Link
          href={`/topics/new?area=${area}`}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink"
        >
          {m.home.newTopic}
        </Link>
      </div>
      {finance && (
        <section className="mt-4 space-y-3">
          <div className="flex justify-end">
            <AmountsToggle />
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {finance.point && <MarginCard point={finance.point} previous={finance.previous} />}
            <div className="lg:col-span-2">
              <MonthChart points={finance.months} current={finance.current} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <FixedCard fixed={finance.fixed} tz={user.timezone} />
            {finance.cards.map((c) => (
              <CreditCard key={c.topic.id} card={c} tz={user.timezone} />
            ))}
          </div>
          <AlertsCard alerts={finance.alerts} />
          {metrics.length > 0 && (
            <details className="rounded-xl border border-line bg-surface p-4">
              <summary className="cursor-pointer text-sm font-medium">
                {m.finance.allMetrics}
              </summary>
              <div className="mt-3">
                <MetricCards series={metrics} />
              </div>
            </details>
          )}
        </section>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {chip(m.common.all, q(undefined, tag), !validStatus)}
        {TOPIC_STATUSES.map((s) => chip(m.topic.statuses[s], q(s, tag), validStatus === s))}
      </div>
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tags.map((t) => chip(`#${t}`, q(validStatus, tag === t ? undefined : t), tag === t))}
        </div>
      )}
      <div className="mt-6">
        {topics.length ? (
          <TopicList topics={sortByUrgency(topics)} tz={user.timezone} />
        ) : (
          <Empty>{m.topic.empty}</Empty>
        )}
      </div>
    </>
  );
}

function financeBoard(
  topics: Awaited<ReturnType<typeof listTopics>>,
  rows: Awaited<ReturnType<typeof listMetrics>>,
  tz: string,
) {
  const now = new Date();
  const current = periodOf(now, tz);
  const fixed = fixedExpenses(topics, now, tz);
  const months = monthlyComparison(rows, {
    current,
    months: 6,
    projectedFixed: fixed.total || null,
  });
  const cards = cardSummaries(topics);
  return {
    current,
    months,
    point: months[months.length - 1],
    previous: [...months].reverse().find((p) => p.period < current && p.income !== null),
    fixed,
    cards,
    alerts: financeAlerts({ cards, fixed: fixed.items }, now, tz),
  };
}
