import {
  deleteDocumentAction,
  deleteEntryAction,
  deleteTaskAction,
  deleteTopicAction,
  linkContactAction,
  setTaskStatusAction,
  setTopicStatusAction,
  unlinkContactAction,
} from "@/app/(app)/actions";
import { deleteReminderAction } from "@/app/(app)/notify-actions";
import { ConfirmButton } from "@/components/action-form";
import { BlockView } from "@/components/blocks/block-view";
import { CardChargesList, PaymentBadge } from "@/components/home";
import { ReminderAddForm } from "@/components/notify-forms";
import { Timeline } from "@/components/timeline";
import { DocumentForm, EntryForm, TaskAddForm } from "@/components/topic-forms";
import { DueBadge } from "@/components/topic-list";
import { Badge, Card, Empty, SectionTitle, Select } from "@/components/ui";
import { m } from "@/i18n";
import { dateInputValue, dueLabel, formatDate, formatDateTime } from "@/lib/format";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { listTopicActivity } from "@/server/repo/activity";
import { NotFoundError } from "@/server/repo/actor";
import { listBlocks } from "@/server/repo/blocks";
import { listEntries } from "@/server/repo/entries";
import { listContacts, listDocuments, listTopicContacts } from "@/server/repo/reference";
import { getNotifySettings, listTopicReminders } from "@/server/repo/reminders";
import { listTasks } from "@/server/repo/tasks";
import { getTopic, listTopics } from "@/server/repo/topics";
import { cardCharges, cardMatches, parseRule, paymentOf, playbookGaps } from "@aissistance/core";
import { getPlaybook } from "@aissistance/playbooks";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const tz = user.timezone;
  const data = await withUser(user.id, async (tx) => ({
    topic: await getTopic(tx, id),
    tasks: await listTasks(tx, id),
    entries: await listEntries(tx, id),
    activity: await listTopicActivity(tx, id),
    contacts: await listTopicContacts(tx, id),
    allContacts: await listContacts(tx),
    documents: await listDocuments(tx, id),
    blocks: await listBlocks(tx, id),
    reminders: await listTopicReminders(tx, id),
    notify: await getNotifySettings(tx, user.id),
    topics: await listTopics(tx),
  })).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const { topic } = data;
  const playbook = getPlaybook(topic.playbookSlug);
  const gaps = playbook
    ? playbookGaps(playbook, {
        attributes: topic.attributes,
        blockKeys: data.blocks.map((b) => b.key),
      })
    : null;
  const declared = new Set(playbook?.blocks.map((b) => b.key));
  const extraBlocks = data.blocks.filter((b) => !declared.has(b.key));
  const rule = topic.recurrenceRule ? parseRule(topic.recurrenceRule) : null;
  const taskTitle = new Map(data.tasks.map((t) => [t.id, t.title]));
  const hasLeadReminders = data.reminders.some((r) => r.topicId === id && r.leadDays !== null);
  // A card's own topic ("Visa BBVA") lists what is charged to it, for checking the statement.
  const cardGroups = [...cardCharges(data.topics)].filter(
    ([card]) => card && cardMatches(topic.title, card),
  );
  const cardName = cardGroups[0]?.[0];
  const charges = cardGroups.flatMap(([, list]) => list).filter((t) => t.id !== id);
  const linkable = data.allContacts.filter((c) => !data.contacts.some((x) => x.id === c.id));

  return (
    <>
      <nav className="text-sm text-muted">
        <Link href={`/areas/${topic.areaSlug}`} className="hover:underline">
          {m.areas[topic.areaSlug as keyof typeof m.areas]}
        </Link>
      </nav>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">{topic.title}</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link href={`/topics/${id}/edit`} className="underline">
            {m.common.edit}
          </Link>
          {topic.status !== "archived" && (
            <form action={setTopicStatusAction}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="status" value="archived" />
              <button type="submit" className="text-muted underline">
                {m.topic.archive}
              </button>
            </form>
          )}
          <form action={deleteTopicAction}>
            <input type="hidden" name="id" value={id} />
            <ConfirmButton message={m.common.confirmDelete}>{m.topic.deleteTopic}</ConfirmButton>
          </form>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge>{m.topic.statuses[topic.status as keyof typeof m.topic.statuses]}</Badge>
        <PaymentBadge payment={paymentOf(topic)} />
        <DueBadge topic={topic} tz={tz} />
        {topic.tags.map((t) => (
          <Badge key={t}>#{t}</Badge>
        ))}
      </div>

      {cardName && (
        <Card className="mt-4">
          <p className="text-sm font-medium">{m.payment.chargesTitle(cardName)}</p>
          <p className="mb-3 text-xs text-muted">{m.payment.chargesIntro}</p>
          {charges.length ? (
            <CardChargesList charges={charges} tz={tz} />
          ) : (
            <Empty>{m.payment.chargesNone}</Empty>
          )}
        </Card>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Card>
          <p className="text-xs text-muted">{m.topic.nextDue}</p>
          <p className="font-medium">
            {topic.nextDueAt
              ? `${formatDate(topic.nextDueAt, tz)} · ${dueLabel(topic.nextDueAt, new Date(), tz)}`
              : m.due.noDate}
          </p>
          {rule && (
            <p className="mt-1 text-xs text-muted">
              ↻ {m.recurrence.describe(rule.freq, rule.interval)} ·{" "}
              {m.recurrence.anchors[topic.recurrenceAnchor as "completion" | "schedule"]}
            </p>
          )}
        </Card>
        <Card>
          <p className="text-xs text-muted">{m.topic.lastDone}</p>
          <p className="font-medium">{formatDate(topic.lastDoneAt, tz)}</p>
        </Card>
      </div>
      {topic.notes && <p className="mt-4 text-sm whitespace-pre-wrap">{topic.notes}</p>}

      {playbook && gaps && (
        <Card className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              <span className="text-muted">{m.playbooks.panel}:</span>{" "}
              <strong>{playbook.title}</strong>
            </p>
            {gaps.fields.length + gaps.blocks.length > 0 ? (
              <Badge tone="warn">{m.playbooks.gaps(gaps.fields.length + gaps.blocks.length)}</Badge>
            ) : (
              <Badge tone="ok">{m.playbooks.complete}</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">{playbook.summary}</p>
          {playbook.fields.length > 0 && (
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
              {playbook.fields.map((f) => {
                const v = topic.attributes[f.key];
                const filled = v !== undefined && v !== null && String(v).trim() !== "";
                return (
                  <div key={f.key} className="contents">
                    <dt className="text-muted">{f.label}</dt>
                    <dd>
                      {filled ? (
                        String(v)
                      ) : f.required ? (
                        <Link href={`/topics/${id}/edit`} className="text-warn underline">
                          {m.playbooks.missing}
                        </Link>
                      ) : (
                        <span className="text-muted">·</span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </Card>
      )}

      {(playbook?.blocks.length || data.blocks.length > 0) && (
        <div className="mt-6 space-y-4">
          {playbook?.blocks.map((pb) => {
            const b = data.blocks.find((x) => x.key === pb.key);
            return b ? (
              <BlockView
                key={b.id}
                block={b}
                topicId={id}
                topicTitle={topic.title}
                tz={tz}
                staleAfterDays={pb.stale_after_days}
              />
            ) : (
              <div
                key={pb.key}
                className="rounded-xl border border-dashed border-line px-4 py-3 text-sm"
              >
                <p className="font-medium">
                  {pb.title} {pb.required && <Badge tone="warn">{m.playbooks.required}</Badge>}
                </p>
                <p className="text-xs text-muted">{m.playbooks.missingBlock}</p>
              </div>
            );
          })}
          {extraBlocks.map((b) => (
            <BlockView key={b.id} block={b} topicId={id} topicTitle={topic.title} tz={tz} />
          ))}
        </div>
      )}

      <SectionTitle>{m.topic.tasks}</SectionTitle>
      {data.tasks.length ? (
        <ul className="mb-3 divide-y divide-line rounded-xl border border-line bg-surface">
          {data.tasks.map((t) => {
            const done = t.status === "done";
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
                <form action={setTaskStatusAction}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="status" value={done ? "todo" : "done"} />
                  <button
                    type="submit"
                    aria-label={done ? m.task.statuses.todo : m.task.statuses.done}
                    className={`flex h-5 w-5 items-center justify-center rounded border ${done ? "border-ok bg-ok text-white" : "border-line"}`}
                  >
                    {done ? "✓" : ""}
                  </button>
                </form>
                <span className={`flex-1 text-sm ${done ? "text-muted line-through" : ""}`}>
                  {t.title}
                </span>
                {t.assignee === "agent" && <Badge tone="accent">{m.task.assignees.agent}</Badge>}
                {t.dueAt && !done && (
                  <span className="text-xs text-muted">{dueLabel(t.dueAt, new Date(), tz)}</span>
                )}
                <form action={deleteTaskAction}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="topic_id" value={id} />
                  <button type="submit" className="text-xs text-muted hover:text-danger">
                    ✕
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{m.topic.noTasks}</Empty>
      )}
      <div className="mt-3">
        <TaskAddForm topicId={id} />
      </div>

      <SectionTitle>{m.reminders.title}</SectionTitle>
      <p className="mb-2 text-sm text-muted">
        {topic.nextDueAt
          ? hasLeadReminders
            ? ""
            : m.reminders.defaults(data.notify.defaultLeadDays)
          : m.reminders.noDue}
      </p>
      {data.reminders.length > 0 && (
        <ul className="mb-3 divide-y divide-line rounded-xl border border-line bg-surface">
          {data.reminders.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
              <span className="flex-1">
                🔔{" "}
                {r.leadDays !== null
                  ? m.reminders.leadDays(r.leadDays)
                  : `${m.reminders.at} ${formatDateTime(r.remindAt, tz)}`}
                {r.taskId && (
                  <span className="text-muted">
                    {" "}
                    · {m.reminders.onTask}: {taskTitle.get(r.taskId)}
                  </span>
                )}
                {r.channels && (
                  <span className="text-muted">
                    {" "}
                    · {r.channels.map((c) => m.reminders.channels[c] ?? c).join(", ")}
                  </span>
                )}
                {r.note && <span className="block text-xs text-muted italic">{r.note}</span>}
              </span>
              <form action={deleteReminderAction}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="topic_id" value={id} />
                <button type="submit" className="text-xs text-muted hover:text-danger">
                  {m.reminders.remove}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <ReminderAddForm topicId={id} />

      <SectionTitle>{m.topic.newEntry}</SectionTitle>
      <Card>
        <EntryForm topicId={id} today={dateInputValue(new Date(), tz)} />
      </Card>

      <SectionTitle>{m.topic.contacts}</SectionTitle>
      {data.contacts.length > 0 && (
        <ul className="mb-3 space-y-2">
          {data.contacts.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <strong>{c.name}</strong>
                {c.specialty ? ` · ${c.specialty}` : ""}
                {c.phone ? ` · ${c.phone}` : ""}
              </span>
              <form action={unlinkContactAction}>
                <input type="hidden" name="topic_id" value={id} />
                <input type="hidden" name="contact_id" value={c.id} />
                <button type="submit" className="text-xs text-muted hover:text-danger">
                  ✕
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {linkable.length > 0 ? (
        <form action={linkContactAction} className="flex gap-2">
          <input type="hidden" name="topic_id" value={id} />
          <Select name="contact_id" aria-label={m.topic.linkContact} className="w-auto">
            {linkable.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <button type="submit" className="rounded-lg border border-line px-3 text-sm">
            {m.topic.linkContact}
          </button>
        </form>
      ) : (
        data.contacts.length === 0 && (
          <Empty>
            <Link href="/contacts" className="underline">
              {m.contacts.new}
            </Link>
          </Empty>
        )
      )}

      <SectionTitle>{m.topic.documents}</SectionTitle>
      {data.documents.length > 0 && (
        <ul className="mb-3 space-y-2">
          {data.documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <a
                  href={d.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-accent underline"
                >
                  {d.title}
                </a>
                <span className="text-xs text-muted"> ({new URL(d.url).hostname})</span>
                {d.expiresAt && (
                  <span className="text-xs text-muted">
                    {" "}
                    · {m.topic.docExpires} {formatDate(d.expiresAt, tz)}
                  </span>
                )}
              </span>
              <form action={deleteDocumentAction}>
                <input type="hidden" name="id" value={d.id} />
                <input type="hidden" name="topic_id" value={id} />
                <button type="submit" className="text-xs text-muted hover:text-danger">
                  ✕
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <DocumentForm topicId={id} />

      <SectionTitle>{m.topic.timeline}</SectionTitle>
      <Timeline
        entries={data.entries}
        activity={data.activity}
        tz={tz}
        entryActions={(e) => (
          <form action={deleteEntryAction} className="mt-1">
            <input type="hidden" name="id" value={e.id} />
            <input type="hidden" name="topic_id" value={id} />
            <button type="submit" className="text-xs text-muted hover:text-danger">
              {m.common.delete}
            </button>
          </form>
        )}
      />
    </>
  );
}
