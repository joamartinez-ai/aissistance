import { m } from "@/i18n";
import { dueLabel, formatDate, formatDateTime } from "@/lib/format";
import type { reminderDeliveries } from "../db/schema";
import { env } from "../env";
import { escapeHtml } from "./telegram";

type Delivery = Pick<
  typeof reminderDeliveries.$inferSelect,
  "payload" | "topicId" | "targetType" | "fireAt" | "dueAt"
>;

export type RenderedMessage = { subject: string; text: string; html: string; telegram: string };

function line(d: Delivery, tz: string, now: Date) {
  const p = d.payload;
  const area = p.area ? (m.areas[p.area as keyof typeof m.areas] ?? p.area) : "";
  const title =
    d.targetType === "task" && p.topic_title ? `${p.title} (${p.topic_title})` : (p.title ?? "");
  const when = d.dueAt
    ? `${dueLabel(d.dueAt, now, tz)} · ${formatDate(d.dueAt, tz)}`
    : `${m.notify.reminderAt} · ${formatDateTime(d.fireAt, tz)}`;
  const url = `${env().APP_URL}/topics/${d.topicId}`;
  return { title, area, when, note: p.note ?? "", url };
}

/** One message for a group of reminders, in every format a channel needs. */
export function renderReminderMessage(
  group: Delivery[],
  tz: string,
  now = new Date(),
): RenderedMessage {
  const lines = [...group]
    .sort((a, b) => (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0))
    .map((d) => line(d, tz, now));
  const subject = m.notify.subject(lines.length, lines[0]?.title ?? "");
  const settings = `${env().APP_URL}/settings`;
  const text = [
    m.notify.intro2,
    "",
    ...lines.flatMap((l) => [
      `• ${l.title}${l.area ? ` [${l.area}]` : ""}: ${l.when}`,
      ...(l.note ? [`  ${l.note}`] : []),
      `  ${l.url}`,
    ]),
    "",
    `${m.notify.footer} ${settings}`,
  ].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1c1c1a">
<p>${escapeHtml(m.notify.intro2)}</p>
<ul style="padding-left:18px">${lines
    .map(
      (l) =>
        `<li style="margin-bottom:10px"><a href="${escapeHtml(l.url)}" style="color:#1f6f5c;font-weight:600">${escapeHtml(l.title)}</a>${
          l.area ? ` <span style="color:#6b6b66">· ${escapeHtml(l.area)}</span>` : ""
        }<br><span>${escapeHtml(l.when)}</span>${
          l.note ? `<br><i style="color:#6b6b66">${escapeHtml(l.note)}</i>` : ""
        }</li>`,
    )
    .join("")}</ul>
<p style="font-size:13px;color:#6b6b66"><a href="${escapeHtml(settings)}" style="color:#6b6b66">${escapeHtml(m.notify.footer)}</a></p>
</div>`;
  const telegram = [
    `<b>${escapeHtml(subject)}</b>`,
    "",
    ...lines.map(
      (l) =>
        `• <a href="${escapeHtml(l.url)}">${escapeHtml(l.title)}</a>${
          l.area ? ` · ${escapeHtml(l.area)}` : ""
        }\n  ${escapeHtml(l.when)}${l.note ? `\n  <i>${escapeHtml(l.note)}</i>` : ""}`,
    ),
  ].join("\n");
  return { subject, text, html, telegram };
}
