import { m } from "@/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import type { activityLog } from "@/server/db/schema";
import type { EntryRow } from "@/server/repo/entries";
import type { ReactNode } from "react";
import { Badge } from "./ui";

type Activity = typeof activityLog.$inferSelect;

type Item =
  | { kind: "entry"; at: Date; entry: EntryRow; actor?: Activity }
  | { kind: "activity"; at: Date; activity: Activity };

function actorName(a: Activity): string {
  if (a.actorType === "user") return m.activity.you;
  return a.actorType === "agent" ? `🤖 ${a.actorLabel}` : a.actorLabel;
}

function ActorTag({ a }: { a?: Activity }) {
  if (!a) return null;
  return (
    <span className="text-xs text-muted">
      {" "}
      · {m.activity.by} {actorName(a)}
    </span>
  );
}

/** Entries and the activity log merged, newest first. */
export function Timeline({
  entries,
  activity,
  tz,
  entryActions,
}: {
  entries: EntryRow[];
  activity: Activity[];
  tz: string;
  entryActions?: (e: EntryRow) => ReactNode;
}) {
  const byTarget = new Map(activity.filter((a) => a.targetId).map((a) => [a.targetId, a]));
  const items: Item[] = [
    ...entries.map((e) => ({
      kind: "entry" as const,
      at: e.occurredAt,
      entry: e,
      actor: byTarget.get(e.id),
    })),
    ...activity
      .filter((a) => a.action !== "entry.create")
      .map((a) => ({ kind: "activity" as const, at: a.createdAt, activity: a })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {items.map((item) =>
        item.kind === "entry" ? (
          <li key={`e-${item.entry.id}`} className="relative">
            <span className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full bg-accent" />
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{formatDate(item.entry.occurredAt, tz)}</span>
              <Badge tone="accent">
                {m.entryKinds[item.entry.kind as keyof typeof m.entryKinds] ?? item.entry.kind}
              </Badge>
              {item.entry.completesCycle && <Badge tone="ok">✓</Badge>}
              <ActorTag a={item.actor} />
            </div>
            <p className="mt-1 text-sm whitespace-pre-wrap">{item.entry.summary}</p>
            {item.entry.links.length > 0 && (
              <ul className="mt-1 text-sm">
                {item.entry.links.map((l) => (
                  <li key={l.url}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-accent underline"
                    >
                      {l.label}
                    </a>{" "}
                    <span className="text-xs text-muted">({new URL(l.url).hostname})</span>
                  </li>
                ))}
              </ul>
            )}
            {item.actor?.reason && (
              <p className="mt-1 text-xs text-muted italic">{item.actor.reason}</p>
            )}
            {entryActions?.(item.entry)}
          </li>
        ) : (
          <li key={`a-${item.activity.id}`} className="relative text-xs text-muted">
            <span className="absolute top-1 -left-[23px] h-1.5 w-1.5 rounded-full bg-line" />
            {formatDateTime(item.activity.createdAt, tz)} · {actorName(item.activity)}{" "}
            {m.activity.actions[item.activity.action] ?? item.activity.action}
            {typeof item.activity.diff.title === "string" && item.activity.targetType !== "topic"
              ? `: ${item.activity.diff.title}`
              : ""}
            {item.activity.reason ? ` (${item.activity.reason})` : ""}
          </li>
        ),
      )}
    </ol>
  );
}
