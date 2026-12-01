import { quickDoneAction } from "@/app/(app)/actions";
import { m } from "@/i18n";
import { dueLabel } from "@/lib/format";
import type { CardSummary, FinanceAlert, FixedItem, MonthPoint } from "@aissistance/core";
import Link from "next/link";
import { CheckButton } from "./done-button";
import { formatAmount } from "./metric-cards";
import { Badge, Card } from "./ui";

/** An amount that the "Ocultar montos" switch can hide. */
export function Amt({ value, unit = "ARS" }: { value: number; unit?: string }) {
  return (
    <span className="amt tabular-nums">
      <span className="amt-v">{formatAmount(value, unit)}</span>
    </span>
  );
}

export const monthName = (period: string, style: "long" | "short" = "long") => {
  const [y, mo] = period.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("es-AR", { month: style, timeZone: "UTC" })
    .format(new Date(Date.UTC(y, mo - 1, 15)))
    .replace(".", "");
};

const shortDate = (d: Date, tz: string) =>
  d.toLocaleDateString("es-AR", { timeZone: tz, day: "2-digit", month: "2-digit" });

function Title({ children, badge }: { children: React.ReactNode; badge?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <h2 className="font-semibold">{children}</h2>
      {badge}
    </div>
  );
}

export function MarginCard({ point, previous }: { point: MonthPoint; previous?: MonthPoint }) {
  const projected = point.incomeProjected || point.fixedProjected;
  const margin = point.income !== null ? point.income - (point.fixed ?? 0) : null;
  return (
    <Card className="flex flex-col">
      <Title badge={projected ? <Badge tone="accent">{m.finance.projection}</Badge> : null}>
        {m.finance.margin(monthName(point.period))}
      </Title>
      {margin !== null ? (
        <p className={`mt-3 text-3xl font-semibold ${margin < 0 ? "text-danger" : ""}`}>
          <Amt value={margin} />
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted">{m.finance.marginNone}</p>
      )}
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-2">
          <dt>{point.incomeProjected ? m.finance.income : m.finance.incomeReal}</dt>
          <dd className="text-muted">
            {point.income !== null ? <Amt value={point.income} /> : m.finance.incomeMissing}
          </dd>
        </div>
        {point.incomeProjected && previous && (
          <p className="text-xs text-muted">
            {m.finance.incomeProjected(monthName(previous.period))}
          </p>
        )}
        <div className="flex justify-between gap-2">
          <dt>{m.finance.fixed}</dt>
          <dd className="text-muted">
            {point.fixed !== null ? <Amt value={point.fixed} /> : m.finance.incomeMissing}
          </dd>
        </div>
        {point.fixedProjected && <p className="text-xs text-muted">{m.finance.fixedProjected}</p>}
      </dl>
    </Card>
  );
}

function LegendSwatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-sm ${className}`} />
      {label}
    </span>
  );
}

/** Grouped bars per month: income and fixed expenses. Projected or missing values are dashed. */
export function MonthChart({ points, current }: { points: MonthPoint[]; current: string }) {
  const max = Math.max(...points.flatMap((p) => [p.income ?? 0, p.fixed ?? 0]), 1);
  const H = 160;
  const bar = (value: number | null, projected: boolean, color: "income" | "fixed") => {
    const solid = color === "income" ? "bg-income" : "bg-fixed";
    const dashed = color === "income" ? "border-income" : "border-fixed";
    if (value === null) {
      return (
        <div
          className="w-full max-w-9 rounded-t-[4px] border-2 border-dashed border-muted/40"
          style={{ height: H * 0.35 }}
        />
      );
    }
    const h = Math.max(4, (value / max) * H);
    return (
      <div
        className={`w-full max-w-9 rounded-t-[4px] ${projected ? `border-2 border-dashed ${dashed}` : solid}`}
        style={{ height: h }}
      />
    );
  };
  const fmt = (v: number | null) => (v === null ? m.finance.incomeMissing : formatAmount(v, "ARS"));
  return (
    <Card>
      <Title>{m.finance.comparison}</Title>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
        <LegendSwatch className="bg-income" label={m.finance.income} />
        <LegendSwatch className="bg-fixed" label={m.finance.fixed} />
        <LegendSwatch className="border border-dashed border-muted" label={m.finance.noData} />
      </div>
      <div
        className="mt-4 grid gap-2"
        style={{ gridTemplateColumns: `repeat(${points.length}, 1fr)` }}
      >
        {points.map((p) => (
          <div
            key={p.period}
            className={`group flex flex-col items-center rounded-lg pt-2 ${p.period === current ? "bg-line/40" : ""}`}
            title={m.finance.barTitle(monthName(p.period), fmt(p.income), fmt(p.fixed))}
          >
            <div
              className="flex w-full items-end justify-center gap-0.5 px-1 group-hover:opacity-80"
              style={{ height: H }}
            >
              {bar(p.income, p.incomeProjected, "income")}
              {bar(p.fixed, p.fixedProjected, "fixed")}
            </div>
            <span
              className={`mt-1 border-t border-line pt-1 text-xs capitalize ${p.period === current ? "font-semibold" : "text-muted"} w-full text-center`}
            >
              {monthName(p.period, "short")}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">{m.finance.comparisonHint}</p>
      <details className="mt-1 text-xs text-muted">
        <summary className="cursor-pointer">{m.metrics.table}</summary>
        <table className="mt-1 w-full">
          <thead>
            <tr>
              <th className="text-left font-normal">{m.metrics.period}</th>
              <th className="text-right font-normal">{m.finance.income}</th>
              <th className="text-right font-normal">{m.finance.fixed}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.period}>
                <td className="capitalize">{monthName(p.period)}</td>
                <td className="text-right">
                  {p.income !== null ? <Amt value={p.income} /> : "–"}
                  {p.incomeProjected ? "*" : ""}
                </td>
                <td className="text-right">
                  {p.fixed !== null ? <Amt value={p.fixed} /> : "–"}
                  {p.fixedProjected ? "*" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Card>
  );
}

export function FixedCard({
  fixed,
  tz,
}: {
  fixed: { items: FixedItem[]; paid: number; pending: number; total: number; missing: number };
  tz: string;
}) {
  const pct = fixed.total ? (fixed.paid / fixed.total) * 100 : 0;
  return (
    <Card className="flex flex-col">
      <Title>{m.finance.fixedTitle}</Title>
      <p className="mt-3 text-3xl font-semibold">
        <Amt value={fixed.total} />
      </p>
      <div className="mt-3 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-line">
        {pct > 0 && <div className="bg-ok" style={{ width: `${pct}%` }} />}
      </div>
      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-ok" />
            {m.finance.paid}
          </dt>
          <dd className="text-muted">
            <Amt value={fixed.paid} />
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-line" />
            {m.finance.pending}
          </dt>
          <dd className="text-muted">
            <Amt value={fixed.pending} />
          </dd>
        </div>
      </dl>
      {fixed.missing > 0 && (
        <p className="mt-2 text-xs text-muted">{m.finance.missing(fixed.missing)}</p>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted">{m.finance.seeList}</summary>
        <ul className="mt-2 divide-y divide-line">
          {fixed.items.map((f) => (
            <li key={f.topic.id} className="flex items-center gap-1">
              {f.paid ? (
                <span className="flex size-11 shrink-0 items-center justify-center">
                  <span className="flex size-6 items-center justify-center rounded-full bg-ok text-xs text-white">
                    ✓
                  </span>
                </span>
              ) : (
                <CheckButton
                  label={`${m.home.done}: ${f.topic.title}`}
                  action={quickDoneAction}
                  fields={{ id: f.topic.id }}
                />
              )}
              <Link
                href={`/topics/${f.topic.id}`}
                className="min-w-0 flex-1 truncate hover:underline"
              >
                {f.topic.title}
              </Link>
              <span className="shrink-0 text-xs text-muted">
                {f.amount !== null ? <Amt value={f.amount} unit={f.payment?.currency} /> : "–"}
                {" · "}
                {f.paid ? m.finance.paidBadge : dueLabel(f.topic.nextDueAt, new Date(), tz)}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

export function CreditCard({ card, tz }: { card: CardSummary; tz: string }) {
  const pct = card.usage !== null ? Math.round(card.usage * 100) : null;
  const tone = pct === null ? "neutral" : pct >= 100 ? "danger" : pct >= 80 ? "warn" : "ok";
  const barColor = tone === "danger" ? "bg-danger" : tone === "warn" ? "bg-warn" : "bg-ok";
  return (
    <Card className="flex flex-col">
      <Title
        badge={
          card.limit !== null ? (
            <Badge>
              {m.finance.limit}&nbsp;
              <Amt value={card.limit} />
            </Badge>
          ) : null
        }
      >
        <Link href={`/topics/${card.topic.id}`} className="hover:underline">
          {m.finance.card(card.topic.title)}
        </Link>
      </Title>
      <p className="mt-3 text-xs font-medium tracking-wide text-muted uppercase">
        {m.finance.openStatement}
      </p>
      {card.current !== null || card.limit !== null ? (
        <>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-2xl font-semibold">
              {card.current !== null ? <Amt value={card.current} /> : "–"}
            </p>
            {pct !== null && <Badge tone={tone}>{m.finance.usage(pct)}</Badge>}
          </div>
          {pct !== null && (
            <div className="relative mt-3 h-2 w-full rounded-full bg-line">
              <div
                className={`h-2 rounded-full ${barColor}`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
              <span className="absolute -top-1 h-4 w-px bg-muted" style={{ left: "80%" }} />
            </div>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">{m.finance.cardEmpty}</p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-line/40 px-3 py-2">
          <p className="text-[11px] tracking-wide text-muted uppercase">{m.finance.closing}</p>
          <p className="font-medium">{card.closingAt ? shortDate(card.closingAt, "UTC") : "–"}</p>
        </div>
        <div className="rounded-lg bg-line/40 px-3 py-2">
          <p className="text-[11px] tracking-wide text-muted uppercase">{m.finance.due}</p>
          <p className="font-medium">{card.dueAt ? shortDate(card.dueAt, tz) : "–"}</p>
        </div>
      </div>
      <div className="mt-3 space-y-1 text-xs text-muted">
        {card.charges.length > 0 && (
          <p>
            {m.finance.charges(card.charges.length)}
            <Amt value={card.chargesTotal} />
          </p>
        )}
        {card.statement !== null && card.dueAt && (
          <p>
            {m.finance.statementLabel}
            <Amt value={card.statement} />
            {m.finance.statementDue(shortDate(card.dueAt, tz))}
          </p>
        )}
      </div>
    </Card>
  );
}

const DOT: Record<FinanceAlert["level"], string> = {
  critical: "bg-danger",
  warning: "bg-warn",
  info: "bg-muted",
};

export function AlertsCard({ alerts }: { alerts: FinanceAlert[] }) {
  return (
    <Card>
      <Title>{m.finance.alerts}</Title>
      {alerts.length ? (
        <ul className="mt-3 space-y-2 text-sm">
          {alerts.map((a, i) => {
            const amount = Number(a.params.amount ?? -1);
            const text = (
              <>
                {m.finance.alertText[a.kind]?.(a.params) ?? a.kind}
                {amount >= 0 && (
                  <>
                    {": "}
                    <Amt value={amount} />
                  </>
                )}
                .
              </>
            );
            const body = a.topicId ? (
              <Link href={`/topics/${a.topicId}`} className="hover:underline">
                {text}
              </Link>
            ) : (
              text
            );
            return (
              <li key={`${a.kind}-${a.topicId ?? i}`} className="flex items-start gap-2">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT[a.level]}`} />
                <span>{body}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">{m.finance.noAlerts}</p>
      )}
    </Card>
  );
}
