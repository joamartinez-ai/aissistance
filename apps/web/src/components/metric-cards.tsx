import { m } from "@/i18n";
import type { MetricSeries } from "@/server/repo/metrics";
import { Card, Empty } from "./ui";

export function formatAmount(value: number, unit: string): string {
  if (/^[A-Z]{3}$/.test(unit)) {
    try {
      return new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: unit,
        maximumFractionDigits: 0,
      }).format(value);
    } catch {
      // Unknown currency code: fall through to a plain number.
    }
  }
  return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value)} ${unit}`.trim();
}

const monthLabel = (period: string) => {
  const [y, mo] = period.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("es-AR", { month: "short", year: "2-digit", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, mo - 1, 15)))
    .replace(".", "");
};

/** One card per metric: latest value, change vs. the previous period, last months as bars. */
export function MetricCards({ series }: { series: MetricSeries[] }) {
  if (!series.length) return <Empty>{m.metrics.empty}</Empty>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {series.map((s) => {
        const [latest, previous] = s.points;
        if (!latest) return null;
        const history = [...s.points].reverse();
        const max = Math.max(...history.map((p) => Math.abs(p.value)), 1);
        const change =
          previous && previous.value !== 0
            ? (latest.value - previous.value) / Math.abs(previous.value)
            : null;
        return (
          <Card key={s.key}>
            <p className="text-xs text-muted">
              {s.label} · {monthLabel(latest.period)}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {formatAmount(latest.value, s.unit)}
            </p>
            <p className="text-xs text-muted">
              {change === null || !previous
                ? m.metrics.noPrevious
                : m.metrics.vsPrevious(
                    `${change > 0 ? "▲" : change < 0 ? "▼" : "="} ${Math.abs(change * 100).toFixed(0)}%`,
                    monthLabel(previous.period),
                  )}
            </p>
            {history.length > 1 && (
              <div
                className="mt-3 flex h-12 items-end gap-0.5 border-b border-line"
                role="img"
                aria-label={history
                  .map((p) => `${monthLabel(p.period)}: ${formatAmount(p.value, s.unit)}`)
                  .join(", ")}
              >
                {history.map((p) => (
                  <div
                    key={p.period}
                    title={`${monthLabel(p.period)}: ${formatAmount(p.value, s.unit)}`}
                    className={`flex-1 rounded-t-[4px] ${p.period === latest.period ? "bg-accent" : "bg-accent/35"} hover:opacity-80`}
                    style={{ height: `${Math.max(4, (Math.abs(p.value) / max) * 100)}%` }}
                  />
                ))}
              </div>
            )}
            {latest.breakdown.length > 0 && (
              <div className="mt-3">
                <p className="text-xs text-muted">{m.metrics.breakdown}</p>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {latest.breakdown.slice(0, 4).map((b) => (
                    <li key={b.label} className="flex justify-between gap-2">
                      <span>{b.label}</span>
                      <span className="tabular-nums">{formatAmount(b.value, s.unit)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <details className="mt-2 text-xs text-muted">
              <summary className="cursor-pointer">{m.metrics.table}</summary>
              <table className="mt-1 w-full">
                <thead>
                  <tr>
                    <th className="text-left font-normal">{m.metrics.period}</th>
                    <th className="text-right font-normal">{m.metrics.value}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.points.map((p) => (
                    <tr key={p.period}>
                      <td>{monthLabel(p.period)}</td>
                      <td className="text-right tabular-nums">{formatAmount(p.value, s.unit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </Card>
        );
      })}
    </div>
  );
}
