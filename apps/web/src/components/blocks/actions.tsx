import { delegateAction } from "@/app/(app)/block-actions";
import { m } from "@/i18n";
import type { BlockAction } from "@aissistance/core";

const icons: Record<string, string> = {
  web: "↗",
  phone: "☎",
  whatsapp: "💬",
  email: "✉",
  map: "📍",
  agent: "🤖",
  in_person: "🏢",
};

function host(target: string): string | null {
  if (!/^https?:/.test(target)) return null;
  try {
    return new URL(target).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Renders block actions as buttons. Links are already normalised and allowlisted by the schema. */
export function ActionButtons({
  actions,
  topicId,
  context,
}: {
  actions: BlockAction[];
  topicId: string;
  context?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((a, i) => {
        const key = `${a.kind}-${i}`;
        if (a.kind === "agent") {
          return (
            <form key={key} action={delegateAction}>
              <input type="hidden" name="topic_id" value={topicId} />
              <input
                type="hidden"
                name="title"
                value={context ? `${a.label} · ${context}` : a.label}
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-accent px-3 py-1.5 text-sm text-accent hover:bg-accent/10"
              >
                {icons.agent} {a.label}
              </button>
            </form>
          );
        }
        if (a.kind === "in_person" || !a.target) {
          return (
            <span
              key={key}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm"
            >
              {icons[a.kind]} {a.label}
              {a.target ? <span className="text-xs text-muted">· {a.target}</span> : null}
            </span>
          );
        }
        const h = host(a.target);
        const external = a.target.startsWith("http");
        return (
          <a
            key={key}
            href={a.target}
            target={external ? "_blank" : undefined}
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink hover:opacity-90"
            title={a.note}
          >
            {icons[a.kind]} {a.label}
            {h && a.kind === "web" ? <span className="text-xs opacity-80">({h})</span> : null}
            {a.who === "agent" ? (
              <span className="text-xs opacity-80">· {m.blocks.agentCan}</span>
            ) : null}
          </a>
        );
      })}
    </div>
  );
}
