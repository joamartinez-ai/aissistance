import { m } from "@/i18n";
import { dueLabel } from "@/lib/format";
import type { TopicRow } from "@/server/repo/topics";
import { isAutomatic, paymentOf, urgency } from "@aissistance/core";
import Link from "next/link";
import { PaymentBadge } from "./home";
import { Badge } from "./ui";

export function DueBadge({ topic, tz }: { topic: TopicRow; tz?: string }) {
  const u = urgency(topic);
  if (!topic.nextDueAt) return null;
  if (isAutomatic(topic)) {
    return (
      <Badge tone="neutral">
        {u === "overdue" ? m.payment.toConfirm : dueLabel(topic.nextDueAt, new Date(), tz)}
      </Badge>
    );
  }
  const tone = u === "overdue" ? "danger" : u === "due_soon" ? "warn" : "neutral";
  return <Badge tone={tone}>{dueLabel(topic.nextDueAt, new Date(), tz)}</Badge>;
}

export function TopicList({
  topics,
  showArea = false,
  tz,
}: {
  topics: TopicRow[];
  showArea?: boolean;
  tz?: string;
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {topics.map((t) => (
        <li key={t.id}>
          <Link
            href={`/topics/${t.id}`}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-line/30"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{t.title}</p>
              <p className="text-xs text-muted">
                {showArea ? `${m.areas[t.areaSlug as keyof typeof m.areas]} · ` : ""}
                {m.topic.statuses[t.status as keyof typeof m.topic.statuses]}
                {t.tags.length ? ` · ${t.tags.map((x) => `#${x}`).join(" ")}` : ""}
              </p>
            </div>
            <span className="flex flex-wrap items-center gap-1.5">
              <PaymentBadge payment={paymentOf(t)} />
              <DueBadge topic={t} tz={tz} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
