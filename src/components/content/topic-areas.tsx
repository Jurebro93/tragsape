import { AreaSection } from "@/components/content/hub-page";
import { TopicSearch } from "@/components/content/topic-search";
import { areaGroups } from "@/lib/content/hubs";
import type { ArticleSummary } from "@/lib/content/types";
import { content } from "@/messages/hr/content";

const t = content.guide;

/** Velika tema (Zdravlje) po istim područjima kao stranice zdravlja: pretraga, skok na područje i popisi. */
export function TopicAreas({ articles }: { articles: ArticleSummary[] }) {
  const groups = areaGroups(articles);
  const { jumpLabel, searchLabel, searchPlaceholder, searchCount, searchEmpty } = t.topic;
  return (
    <TopicSearch
      articles={articles.map(({ slug, title, animals }) => ({ slug, title, animals }))}
      labels={{ searchLabel, searchPlaceholder, searchCount, searchEmpty }}
    >
      <nav aria-label={jumpLabel} className="flex flex-wrap gap-2">
        {groups.map(({ group, articles: list }) => (
          <a
            key={group}
            href={`#podrucje-${group}`}
            className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[15px] font-semibold text-plum no-underline hover:bg-butter"
          >
            {t.hubs.groups[group].title} <span className="ml-1.5 text-plum-soft">{list.length}</span>
          </a>
        ))}
      </nav>
      {groups.map((area) => (
        <AreaSection key={area.group} area={area} />
      ))}
    </TopicSearch>
  );
}
