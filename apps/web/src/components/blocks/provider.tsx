import { m } from "@/i18n";
import type { Provider } from "@aissistance/core";
import { Badge } from "../ui";
import { ActionButtons } from "./actions";

export function ProviderDetails({ p, topicId }: { p: Provider; topicId: string }) {
  const coverageTone =
    p.coverage?.status === "accepted"
      ? "ok"
      : p.coverage?.status === "not_accepted"
        ? "danger"
        : "neutral";
  return (
    <div className="space-y-2">
      <div>
        <p className="font-semibold">{p.name}</p>
        <p className="text-sm text-muted">
          {[
            p.specialty,
            p.address,
            p.distance_km !== undefined ? m.blocks.distance(p.distance_km) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {p.rating && (
          <span>
            <strong>{p.rating.value.toFixed(1)}</strong> <span className="text-warn">★</span>
            <span className="text-xs text-muted">
              {p.rating.count !== undefined ? ` ${m.blocks.reviews(p.rating.count)}` : ""} ·{" "}
              {m.blocks.ratingFrom(p.rating.source)}
            </span>
          </span>
        )}
        {p.coverage && (
          <Badge tone={coverageTone}>
            {m.blocks.coverage[p.coverage.status]}
            {p.coverage.plan ? ` · ${p.coverage.plan}` : ""}
          </Badge>
        )}
      </div>
      {p.hours && (
        <p className="text-xs text-muted">
          {m.blocks.hours}: {p.hours}
        </p>
      )}
      {p.notes && <p className="text-sm whitespace-pre-wrap">{p.notes}</p>}
      {p.actions.length > 0 && (
        <ActionButtons actions={p.actions} topicId={topicId} context={p.name} />
      )}
    </div>
  );
}
