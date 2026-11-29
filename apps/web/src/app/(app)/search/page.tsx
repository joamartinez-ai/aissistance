import { TopicList } from "@/components/topic-list";
import { Empty, Input, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { listTopics } from "@/server/repo/topics";

export default async function SearchPage({
  searchParams,
}: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const user = await requireUser();
  const query = q.trim().slice(0, 100);
  const results = query
    ? await withUser(user.id, (tx) => listTopics(tx, { q: query, includeArchived: true }))
    : [];
  return (
    <>
      <h1 className="text-2xl font-semibold">{m.search.title}</h1>
      <form className="mt-4 flex gap-2">
        <Input
          name="q"
          defaultValue={query}
          placeholder={m.search.placeholder}
          aria-label={m.search.title}
        />
        <button
          type="submit"
          className="rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink"
        >
          {m.search.title}
        </button>
      </form>
      {query && (
        <>
          <SectionTitle>{m.search.results}</SectionTitle>
          {results.length ? (
            <TopicList topics={results} showArea tz={user.timezone} />
          ) : (
            <Empty>{m.search.none}</Empty>
          )}
        </>
      )}
    </>
  );
}
