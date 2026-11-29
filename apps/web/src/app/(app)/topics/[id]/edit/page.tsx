import { TopicForm } from "@/components/topic-form";
import { m } from "@/i18n";
import { dateInputValue } from "@/lib/format";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { NotFoundError } from "@/server/repo/actor";
import { getTopic } from "@/server/repo/topics";
import { PLAYBOOKS, getPlaybook } from "@aissistance/playbooks";
import { notFound } from "next/navigation";

export default async function EditTopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const topic = await withUser(user.id, (tx) => getTopic(tx, id)).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-semibold">
        {m.common.edit}: {topic.title}
      </h1>
      <TopicForm
        cancelHref={`/topics/${id}`}
        values={{
          id,
          area: topic.areaSlug,
          title: topic.title,
          notes: topic.notes,
          status: topic.status,
          tags: topic.tags,
          next_due_at: dateInputValue(topic.nextDueAt, user.timezone),
          last_done_at: dateInputValue(topic.lastDoneAt, user.timezone),
          recurrence_rule: topic.recurrenceRule,
          recurrence_anchor: topic.recurrenceAnchor,
          playbook_slug: topic.playbookSlug,
          attributes: topic.attributes,
        }}
        playbooks={PLAYBOOKS.map((p) => ({ slug: p.slug, title: p.title, area: p.area }))}
        fields={getPlaybook(topic.playbookSlug)?.fields ?? []}
      />
    </div>
  );
}
