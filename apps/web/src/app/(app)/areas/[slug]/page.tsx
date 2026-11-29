import { MetricCards } from "@/components/metric-cards";
import { TopicList } from "@/components/topic-list";
import { Empty } from "@/components/ui";
import { m } from "@/i18n";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { metricSeries } from "@/server/repo/metrics";
import { listTags, listTopics } from "@/server/repo/topics";
import { AREA_SLUGS, type AreaSlug, TOPIC_STATUSES, sortByUrgency } from "@aissistance/core";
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
  const { topics, tags, metrics } = await withUser(user.id, async (tx) => ({
    topics: await listTopics(tx, { area, status: validStatus, tag }),
    tags: await listTags(tx),
    metrics: area === "finance" ? await metricSeries(tx) : [],
  }));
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
      {area === "finance" && (
        <section className="mt-4">
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
            {m.metrics.title}
          </h2>
          <MetricCards series={metrics} />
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
