import { chooseOptionAction, deleteBlockAction } from "@/app/(app)/block-actions";
import { m } from "@/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import type { BlockRow } from "@/server/repo/blocks";
import { type BlockData, type BlockType, blockDataSchemas, isStale } from "@aissistance/core";
import type { ReactNode } from "react";
import { Badge, Card } from "../ui";
import { ActionButtons } from "./actions";
import { ProviderDetails } from "./provider";

function googleCalendarUrl(a: BlockData<"appointment">, title: string): string {
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const end = a.ends_at ?? new Date(a.starts_at.getTime() + 60 * 60_000);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${fmt(a.starts_at)}/${fmt(end)}`,
    location: a.location ?? "",
    details: [a.provider, a.prep].filter(Boolean).join("\n"),
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

function host(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}

export function BlockView({
  block,
  topicId,
  topicTitle,
  tz,
  staleAfterDays,
}: {
  block: BlockRow;
  topicId: string;
  topicTitle: string;
  tz: string;
  staleAfterDays?: number;
}) {
  const schema = blockDataSchemas[block.type as BlockType];
  const parsed = schema?.safeParse(block.data);
  if (!parsed?.success) return null;
  const type = block.type as BlockType;
  let body: ReactNode = null;

  if (type === "provider_card") {
    body = <ProviderDetails p={parsed.data as BlockData<"provider_card">} topicId={topicId} />;
  } else if (type === "options_list") {
    const d = parsed.data as BlockData<"options_list">;
    const items = [...d.items].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
    body = (
      <div className="space-y-3">
        {d.criteria.length > 0 && (
          <p className="text-xs text-muted">
            {m.blocks.criteria}: {d.criteria.join(", ")}
          </p>
        )}
        {items.map((item) => {
          const chosen = d.chosen_key === item.key;
          return (
            <div
              key={item.key}
              className={`rounded-lg border p-3 ${chosen ? "border-accent bg-accent/5" : "border-line"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {item.rank !== undefined && <Badge>{m.blocks.rank(item.rank)}</Badge>}
                  {chosen && <Badge tone="accent">{m.blocks.chosen}</Badge>}
                </div>
                {!chosen && (
                  <form action={chooseOptionAction}>
                    <input type="hidden" name="topic_id" value={topicId} />
                    <input type="hidden" name="key" value={block.key} />
                    <input type="hidden" name="item_key" value={item.key} />
                    <button
                      type="submit"
                      className="rounded-lg border border-line px-3 py-1 text-sm hover:border-accent"
                    >
                      {m.blocks.choose}
                    </button>
                  </form>
                )}
              </div>
              <div className="mt-2">
                <ProviderDetails p={item.provider} topicId={topicId} />
              </div>
              {item.why && <p className="mt-2 text-xs text-muted italic">{item.why}</p>}
            </div>
          );
        })}
      </div>
    );
  } else if (type === "action_buttons") {
    const d = parsed.data as BlockData<"action_buttons">;
    body = <ActionButtons actions={d.actions} topicId={topicId} context={topicTitle} />;
  } else if (type === "appointment") {
    const d = parsed.data as BlockData<"appointment">;
    body = (
      <div className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-lg font-semibold">{formatDateTime(d.starts_at, tz)}</p>
          <Badge
            tone={d.status === "cancelled" ? "danger" : d.status === "done" ? "neutral" : "ok"}
          >
            {m.blocks.appointmentStatus[d.status]}
          </Badge>
        </div>
        <p className="text-muted">{[d.provider, d.location].filter(Boolean).join(" · ")}</p>
        {d.confirmation_code && (
          <p>
            {m.blocks.confirmation}: <code>{d.confirmation_code}</code>
          </p>
        )}
        {d.prep && (
          <p className="whitespace-pre-wrap">
            <strong>{m.blocks.prep}:</strong> {d.prep}
          </p>
        )}
        {d.status !== "cancelled" && (
          <div className="flex flex-wrap gap-3">
            <a
              href={googleCalendarUrl(d, `${topicTitle}${d.provider ? ` · ${d.provider}` : ""}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline"
            >
              {m.blocks.addToCalendar}
            </a>
            <a
              href={`/topics/${topicId}/blocks/${block.key}/ics`}
              className="text-accent underline"
            >
              {m.blocks.downloadIcs}
            </a>
          </div>
        )}
      </div>
    );
  } else if (type === "requirements") {
    const d = parsed.data as BlockData<"requirements">;
    body = (
      <div className="grid gap-4 text-sm sm:grid-cols-3">
        {d.documents.length > 0 && (
          <div>
            <p className="mb-1 font-medium">{m.blocks.documents}</p>
            <ul className="list-disc pl-5">
              {d.documents.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
        {d.accounts.length > 0 && (
          <div>
            <p className="mb-1 font-medium">{m.blocks.accountsNeeded}</p>
            <ul className="space-y-1">
              {d.accounts.map((a) => (
                <li key={a.provider}>
                  {a.url ? (
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-accent underline"
                    >
                      {a.provider}
                    </a>
                  ) : (
                    a.provider
                  )}{" "}
                  {a.status !== "unknown" && (
                    <Badge tone={a.status === "exists" ? "ok" : "warn"}>
                      {m.accounts.statuses[a.status as keyof typeof m.accounts.statuses]}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {d.costs.length > 0 && (
          <div>
            <p className="mb-1 font-medium">{m.blocks.costs}</p>
            <ul>
              {d.costs.map((c) => (
                <li key={c.label}>
                  {c.label}:{" "}
                  {c.amount.toLocaleString("es-AR", { style: "currency", currency: c.currency })}
                </li>
              ))}
            </ul>
          </div>
        )}
        {d.notes && <p className="sm:col-span-3 whitespace-pre-wrap">{d.notes}</p>}
      </div>
    );
  } else if (type === "steps") {
    const d = parsed.data as BlockData<"steps">;
    body = (
      <ol className="space-y-1 text-sm">
        {d.items.map((s, i) => (
          <li key={`${i}-${s.title}`} className="flex items-start gap-2">
            <span className={s.status === "done" ? "text-ok" : "text-muted"}>
              {s.status === "done" ? "✓" : s.status === "skipped" ? "–" : `${i + 1}.`}
            </span>
            <span className={s.status === "done" ? "text-muted line-through" : ""}>
              {s.title}
              {s.who === "agent" && (
                <span className="text-xs text-muted"> · 🤖 {m.blocks.whoAgent}</span>
              )}
              {s.note && <span className="block text-xs text-muted">{s.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    );
  } else if (type === "key_facts") {
    const d = parsed.data as BlockData<"key_facts">;
    body = (
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {d.items.map((f) => (
          <div key={f.label} className="contents">
            <dt className="text-muted">{f.label}</dt>
            <dd>
              {f.value}
              {f.source_url && (
                <a
                  href={f.source_url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="ml-1 text-xs text-accent"
                >
                  ({host(f.source_url)})
                </a>
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  } else if (type === "note") {
    body = <p className="text-sm whitespace-pre-wrap">{(parsed.data as BlockData<"note">).text}</p>;
  }

  const stale = isStale(block.verifiedAt, staleAfterDays);
  return (
    <Card>
      {block.title && <h3 className="mb-3 font-semibold">{block.title}</h3>}
      {body}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-muted">
        <span>
          {block.verifiedAt && (
            <>
              {m.blocks.verified} {formatDate(block.verifiedAt, tz)}
            </>
          )}
          {block.sources.length > 0 && (
            <>
              {" · "}
              {m.blocks.source}:{" "}
              {block.sources.map((s, i) => (
                <a
                  key={s}
                  href={s}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="underline"
                >
                  {i > 0 ? ", " : ""}
                  {host(s)}
                </a>
              ))}
            </>
          )}
          {stale && (
            <span className="ml-2">
              <Badge tone="warn">{m.blocks.stale}</Badge>
            </span>
          )}
        </span>
        <form action={deleteBlockAction}>
          <input type="hidden" name="topic_id" value={topicId} />
          <input type="hidden" name="key" value={block.key} />
          <button type="submit" className="hover:text-danger">
            {m.blocks.remove}
          </button>
        </form>
      </div>
    </Card>
  );
}
