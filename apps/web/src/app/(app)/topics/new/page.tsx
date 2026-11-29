import { TopicForm } from "@/components/topic-form";
import { m } from "@/i18n";
import { AREA_SLUGS, type AreaSlug } from "@aissistance/core";
import { PLAYBOOKS } from "@aissistance/playbooks";

type Search = Promise<{ area?: string }>;

export default async function NewTopicPage({ searchParams }: { searchParams: Search }) {
  const { area } = await searchParams;
  const initial = AREA_SLUGS.includes(area as AreaSlug) ? (area as AreaSlug) : "health";
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-semibold">{m.home.newTopic}</h1>
      <TopicForm
        values={{ area: initial }}
        cancelHref={area ? `/areas/${initial}` : "/"}
        playbooks={PLAYBOOKS.map((p) => ({ slug: p.slug, title: p.title, area: p.area }))}
      />
    </div>
  );
}
