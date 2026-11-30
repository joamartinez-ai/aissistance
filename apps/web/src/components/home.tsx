import { quickDoneAction } from "@/app/(app)/actions";
import { m } from "@/i18n";
import type { TopicRow } from "@/server/repo/topics";
import { type Payment, isAutomatic, paymentOf } from "@aissistance/core";
import Link from "next/link";
import { CheckButton } from "./done-button";
import { formatAmount } from "./metric-cards";
import { DueBadge } from "./topic-list";
import { Badge, Card } from "./ui";

export function PaymentBadge({ payment }: { payment: Payment | null }) {
  if (!payment) return null;
  const text =
    payment.method === "card" && payment.card
      ? `${m.payment.short.card} ${payment.card}`
      : m.payment.short[payment.method];
  return <Badge tone={payment.method === "manual" ? "warn" : "neutral"}>{text}</Badge>;
}

/** A dashboard list: each row has a one-tap check, the title, its payment tag and due date. */
export function HomeTopicList({
  topics,
  tz,
  muted = false,
}: {
  topics: TopicRow[];
  tz: string;
  muted?: boolean;
}) {
  return (
    <ul
      className={`divide-y divide-line overflow-hidden rounded-xl border border-line ${muted ? "bg-bg" : "bg-surface"}`}
    >
      {topics.map((t) => {
        const payment = paymentOf(t);
        const auto = isAutomatic(t);
        return (
          <li key={t.id} className="flex items-center gap-1 pr-4 pl-1">
            <CheckButton
              label={`${auto ? m.home.confirm : m.home.done}: ${t.title}`}
              action={quickDoneAction}
              fields={{ id: t.id }}
            />
            <Link
              href={`/topics/${t.id}`}
              className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 py-3 hover:underline"
            >
              <div className="min-w-0">
                <p className={`truncate font-medium ${muted ? "text-muted" : ""}`}>{t.title}</p>
                <p className="text-xs text-muted">
                  {m.areas[t.areaSlug as keyof typeof m.areas] ?? t.areaSlug}
                  {payment?.amount != null
                    ? ` · ${formatAmount(payment.amount, payment.currency)}`
                    : ""}
                </p>
              </div>
              <span className="flex flex-wrap items-center gap-1.5">
                <PaymentBadge payment={payment} />
                <DueBadge topic={t} tz={tz} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StatTiles({
  stats,
}: {
  stats: { label: string; value: number; note?: string; tone?: "danger" }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stats.map((s) => (
        <Card key={s.label} className="p-3">
          <p className="text-xs text-muted">{s.label}</p>
          <p
            className={`mt-1 text-3xl font-semibold tabular-nums ${s.tone === "danger" && s.value > 0 ? "text-danger" : ""}`}
          >
            {s.value}
          </p>
          {s.note && <p className="text-xs text-muted">{s.note}</p>}
        </Card>
      ))}
    </div>
  );
}

const shortDay = (d: Date, tz: string) =>
  d.toLocaleDateString("es-AR", { timeZone: tz, day: "numeric", month: "short" }).replace(".", "");

function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-accent" />
        {m.home.chart.you}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-muted/45" />
        {m.home.chart.automatic}
      </span>
    </div>
  );
}

/** Stacked bars, one per week: what the user has to do (bottom) and what pays itself (top). */
export function WeeklyChart({
  weeks,
}: {
  /** Week starts are UTC midnights that stand for the user's local days (see weeklyLoad). */
  weeks: { start: Date; manual: number; automatic: number }[];
}) {
  const max = Math.max(...weeks.map((w) => w.manual + w.automatic), 1);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{m.home.chart.title}</p>
        <Legend />
      </div>
      <div className="mt-4 grid grid-cols-5 gap-3">
        {weeks.map((w) => {
          const label = m.home.chart.week(shortDay(w.start, "UTC"));
          const total = w.manual + w.automatic;
          return (
            <div
              key={w.start.toISOString()}
              className="group flex flex-col items-center"
              title={m.home.chart.bar(label, w.manual, w.automatic)}
            >
              <div className="flex h-28 w-full flex-col items-center justify-end border-b border-line">
                <span className="mb-1 text-xs text-muted tabular-nums">{total || ""}</span>
                <div className="flex w-full max-w-10 flex-col gap-0.5 group-hover:opacity-80">
                  {w.automatic > 0 && (
                    <div
                      className="rounded-t-[4px] bg-muted/45"
                      style={{ height: `${(w.automatic / max) * 88}px` }}
                    />
                  )}
                  {w.manual > 0 && (
                    <div
                      className={`bg-accent ${w.automatic > 0 ? "" : "rounded-t-[4px]"}`}
                      style={{ height: `${(w.manual / max) * 88}px` }}
                    />
                  )}
                </div>
              </div>
              <span className="mt-1 text-center text-[11px] text-muted">{label}</span>
            </div>
          );
        })}
      </div>
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer">{m.metrics.table}</summary>
        <ul className="mt-1 space-y-0.5">
          {weeks.map((w) => (
            <li key={w.start.toISOString()}>
              {m.home.chart.bar(m.home.chart.week(shortDay(w.start, "UTC")), w.manual, w.automatic)}
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

/** Upcoming payment amounts per currency, split into manual and automatic. */
export function AmountsCard({ topics }: { topics: TopicRow[] }) {
  const byCurrency = new Map<string, { manual: number; automatic: number }>();
  let missing = 0;
  for (const t of topics) {
    const p = paymentOf(t);
    if (!p || p.amount == null) {
      missing++;
      continue;
    }
    const row = byCurrency.get(p.currency) ?? { manual: 0, automatic: 0 };
    if (p.method === "manual") row.manual += p.amount;
    else row.automatic += p.amount;
    byCurrency.set(p.currency, row);
  }
  if (!byCurrency.size) return null;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{m.home.amounts.title}</p>
        <Legend />
      </div>
      <div className="mt-3 space-y-4">
        {[...byCurrency].map(([cur, v]) => {
          const total = v.manual + v.automatic;
          return (
            <div key={cur}>
              <p className="text-2xl font-semibold tabular-nums">{formatAmount(total, cur)}</p>
              <div className="mt-2 flex h-3 w-full gap-0.5 overflow-hidden rounded-[4px]">
                {v.manual > 0 && (
                  <div
                    className="bg-accent"
                    style={{ width: `${(v.manual / total) * 100}%` }}
                    title={`${m.home.amounts.manual}: ${formatAmount(v.manual, cur)}`}
                  />
                )}
                {v.automatic > 0 && (
                  <div
                    className="bg-muted/45"
                    style={{ width: `${(v.automatic / total) * 100}%` }}
                    title={`${m.home.amounts.automatic}: ${formatAmount(v.automatic, cur)}`}
                  />
                )}
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted">
                <span>
                  {m.home.amounts.manual}: {formatAmount(v.manual, cur)}
                </span>
                <span>
                  {m.home.amounts.automatic}: {formatAmount(v.automatic, cur)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {missing > 0 && <p className="mt-2 text-xs text-muted">{m.home.amounts.missing(missing)}</p>}
    </Card>
  );
}

/** The topics charged to one card, for its statement. */
export function CardChargesList({ charges, tz }: { charges: TopicRow[]; tz: string }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {charges.map((t) => {
        const p = paymentOf(t);
        return (
          <li key={t.id} className="flex items-center justify-between gap-2">
            <Link href={`/topics/${t.id}`} className="truncate hover:underline">
              {t.title}
            </Link>
            <span className="shrink-0 text-muted tabular-nums">
              {[
                p?.amount != null ? formatAmount(p.amount, p.currency) : null,
                t.nextDueAt ? shortDay(t.nextDueAt, tz) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
