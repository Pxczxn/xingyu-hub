import { Link } from "react-router-dom";
import type { SectionStatus } from "@/components/shared/SectionState";
import type { EventView } from "@/api/events/events.types";
import type { GalaxySummary } from "@/api/galaxies/galaxies.types";
import type { TopicSummary } from "@/api/topics/topics.types";
import { TrendingTopicsPanel } from "./TrendingTopicsPanel";
import { CommunityEventsPanel } from "./CommunityEventsPanel";
import type { RecommendedCreator } from "../use-recommended-creators";

/*
 * Right-hand column of the home page (1/3 on desktop):
 *   热门话题 · 推荐创作者 · 社区活动
 *
 * Every module is non-critical and independent. Each one owns its own
 * loading / error / empty state, and the home-specific rule is "empty means
 * invisible": a module with nothing to show renders NOTHING rather than a
 * placeholder box, so an empty rail never leaves a tall blank column beside the
 * feed. A module whose request FAILED still renders (as an error box) — the two
 * cases are deliberately not merged, because "we could not load this" is
 * information and "there is nothing here" is not.
 *
 * `hasSidebarContent` is exported so the page can size the feed column (full
 * width vs. 2/3) from the SAME rule the rail uses. One implementation, so the
 * two can never disagree.
 */

export type HomeSidebarSection<T> = { status: SectionStatus; items: T[] };

export function hasSidebarContent(sections: HomeSidebarSection<unknown>[]): boolean {
  return sections.some((section) => section.status !== "empty");
}

export function HomeSidebar({
  topics,
  events,
  galaxies,
}: {
  topics: HomeSidebarSection<TopicSummary>;
  creators?: HomeSidebarSection<RecommendedCreator>;
  events: HomeSidebarSection<EventView>;
  galaxies?: HomeSidebarSection<GalaxySummary>;
  signedIn?: boolean;
  followError?: string | null;
  pendingUsername?: string | null;
  onToggleFollow?: (creator: RecommendedCreator) => void;
}) {
  if (!hasSidebarContent([topics, events, ...(galaxies ? [galaxies] : [])])) return null;

  return (
    /*
     * 首页边注：我的星系 → 社区活动 → 热门话题。
     * 推荐创作者已归属「发现 · 创作者」与「发现 · 文章」，不再在首页重复堆叠。
     */
    <div className="flex flex-col gap-4">
      {galaxies && galaxies.status === "ready" && galaxies.items.length > 0 ? (
        <section
          aria-labelledby="home-my-galaxies"
          className="rounded-card border border-border bg-card p-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="home-my-galaxies" className="text-meta font-semibold text-primary">
              我的星系
            </h2>
            <Link
              to="/galaxies"
              className="shrink-0 rounded-md px-2 py-0.5 text-caption font-medium text-foreground-soft transition-colors hover:bg-surface-sunken hover:text-foreground"
            >
              全部 →
            </Link>
          </div>
          <ul className="mt-3 flex list-none flex-wrap gap-2 p-0">
            {galaxies.items.slice(0, 6).map((galaxy) => (
              <li key={galaxy.id}>
                <Link
                  to={`/galaxies/${encodeURIComponent(galaxy.slug)}`}
                  className="focus-ring inline-flex items-center rounded-full border border-border bg-surface-sunken/60 px-3 py-1 text-caption text-foreground transition-colors hover:border-accent-line hover:text-accent-strong"
                >
                  {galaxy.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <CommunityEventsPanel status={events.status} items={events.items} />
      <TrendingTopicsPanel status={topics.status} items={topics.items} />
    </div>
  );
}
