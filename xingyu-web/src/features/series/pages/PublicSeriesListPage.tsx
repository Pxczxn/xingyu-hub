import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Flame, Users } from "lucide-react";
import { bookshelfApi } from "@/api/bookshelf/bookshelf.api";
import type { BookshelfCard } from "@/api/bookshelf/bookshelf.types";
import { seriesApi } from "@/api/series/series.api";
import type {
  PublicSeriesSummary,
  SeriesCategory,
  SeriesSort,
} from "@/api/series/series.types";
import { SectionRail } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { SearchField } from "@/components/shared/SearchField";
import { Button, buttonVariants } from "@/components/ui/button";
import { SeriesCover } from "@/components/visual/SeriesCover";
import { useAuth } from "@/features/auth/auth.store";
import { DiscoverFrame } from "@/features/discover/components/DiscoverFrame";
import { cn } from "@/lib/cn";
import { SeriesWorkCard } from "../components/SeriesWorkCard";
import { useSeriesFeed } from "../useSeriesFeed";

const SEARCH_DEBOUNCE_MS = 250;

const SORT_OPTIONS: ReadonlyArray<{ value: SeriesSort; label: string }> = [
  { value: "latest", label: "最新" },
  { value: "hot", label: "热门" },
  { value: "chapters", label: "章数最多" },
];

type AuthorRankItem = {
  username: string;
  displayName: string;
  count: number;
};

export function PublicSeriesListPage() {
  const { isAuthenticated } = useAuth();
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [sort, setSort] = useState<SeriesSort>("latest");
  const [categories, setCategories] = useState<SeriesCategory[]>([]);
  const [hotSeries, setHotSeries] = useState<PublicSeriesSummary[]>([]);
  const [shelfItems, setShelfItems] = useState<PublicSeriesSummary[]>([]);
  const [bookshelf, setBookshelf] = useState<BookshelfCard[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(keyword.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    let active = true;
    seriesApi
      .listCategories()
      .then((list) => {
        if (active) setCategories(list);
      })
      .catch(() => undefined);
    seriesApi
      .searchPublic({ limit: 50 })
      .then((page) => {
        if (active) setShelfItems(page.items ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    seriesApi
      .searchPublic({ category: activeCategory || undefined, sort: "hot", limit: 5 })
      .then((page) => {
        if (active) setHotSeries(page.items ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeCategory]);

  useEffect(() => {
    if (!isAuthenticated) {
      setBookshelf([]);
      return;
    }
    let active = true;
    bookshelfApi
      .list({ limit: 4 })
      .then((page) => {
        if (active) setBookshelf(page.items ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const searching = query.length > 0;
  const browse = useSeriesFeed("", true, { category: activeCategory, sort });
  const search = useSeriesFeed(query, searching, { category: activeCategory, sort });
  const feed = searching ? search : browse;

  const catalogEmpty =
    !searching &&
    !activeCategory &&
    !browse.loading &&
    !browse.error &&
    browse.items.length === 0 &&
    /*
     * `total` 允许为 null（服务端没给总数时）。此前写成 `=== 0`，null 会被
     * 判成"非空"，于是整个广场没有星册时页面反而落到「该分类下暂无公开星册」
     * 这句分类文案上——明明没选分类。
     */
    (browse.total ?? 0) === 0;

  const allTotal =
    categories.reduce((sum, cat) => sum + cat.count, 0) || (browse.total ?? 0);
  const activeTotal = feed.total ?? feed.items.length;
  const showSpotlight =
    !searching &&
    sort === "latest" &&
    !feed.loading &&
    !feed.error &&
    feed.items.length > 0 &&
    (!activeCategory || activeTotal >= 3);
  const featured = showSpotlight ? (hotSeries[0] ?? feed.items[0]) : null;
  const gridItems = featured ? feed.items.filter((item) => item.id !== featured.id) : feed.items;
  const showCategorizedShelves =
    !searching &&
    !activeCategory &&
    sort === "latest" &&
    categories.length > 0 &&
    shelfItems.length > 0;

  const categoryShelves = useMemo(() => {
    if (!showCategorizedShelves) return [];
    const featuredId = featured?.id;
    const shelves = categories
      .map((cat) => {
        const items = shelfItems.filter(
          (item) => item.category === cat.name && item.id !== featuredId,
        );
        return {
          name: cat.name,
          totalCount: cat.count,
          items: items.slice(0, 4),
          isRealCategory: true,
        };
      })
      .filter((shelf) => shelf.items.length > 0);

    const uncategorized = shelfItems.filter(
      (item) => !item.category && item.id !== featuredId,
    );
    if (uncategorized.length > 0) {
      shelves.push({
        name: "更多星册",
        totalCount: uncategorized.length,
        items: uncategorized.slice(0, 4),
        isRealCategory: false,
      });
    }
    return shelves;
  }, [categories, featured?.id, shelfItems, showCategorizedShelves]);

  const columnAuthors = useMemo<AuthorRankItem[]>(() => {
    const map = new Map<string, AuthorRankItem>();
    const seenSeriesIds = new Set<string>();
    const source = activeCategory
      ? [...hotSeries, ...feed.items].filter((item) => item.category === activeCategory)
      : [...hotSeries, ...shelfItems, ...feed.items];
    for (const item of source) {
      if (seenSeriesIds.has(item.id)) continue;
      seenSeriesIds.add(item.id);
      const username = item.author.username;
      const displayName = item.author.displayName?.trim() || `@${username}`;
      const existing = map.get(username);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(username, { username, displayName, count: 1 });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [activeCategory, feed.items, hotSeries, shelfItems]);

  return (
    <DiscoverFrame
      title="星册广场"
      description="沿着一条主题线索，完整读完一本星册。"
      contentClassName="mt-5"
      actions={
        !catalogEmpty ? (
          <SearchField
            value={keyword}
            onChange={setKeyword}
            ariaLabel="搜索星册"
            placeholder="搜索星册名称、简介或作者"
            className="w-full sm:w-72"
          />
        ) : undefined
      }
    >
      {catalogEmpty ? (
        <PageState
          kind="empty"
          title="还没有公开的星册"
          description="星册内容正在汇集，先去探索感兴趣的话题与创作者。"
        />
      ) : (
        <>
          <div
            role="tablist"
            aria-label="星册分类"
            className="mb-4 flex flex-wrap items-center gap-2 xl:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === ""}
              onClick={() => setActiveCategory("")}
              className={cn(
                "focus-ring shrink-0 rounded-chip px-3 py-1.5 text-caption font-medium transition-colors",
                activeCategory === ""
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground-soft hover:border-foreground/25 hover:text-foreground",
              )}
            >
              全部
            </button>
            {categories.map((cat) => {
              const selected = activeCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(selected ? "" : cat.name)}
                  className={cn(
                    "focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-chip px-3 py-1.5 text-caption font-medium transition-colors",
                    selected
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-foreground-soft hover:border-foreground/25 hover:text-foreground",
                  )}
                >
                  <span>{cat.name}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      selected ? "text-primary-foreground/75" : "text-muted-foreground",
                    )}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start xl:grid-cols-[188px_minmax(0,1fr)_280px]">
            <aside
              aria-label="星册分类"
              className="scrollbar-none sticky top-[calc(var(--shell-header-height)+var(--discover-tabs-height,2.6875rem)+1.5rem)] hidden xl:block xl:max-h-[calc(100vh-var(--shell-header-height)-var(--discover-tabs-height,2.6875rem)-2.5rem)] xl:overflow-y-auto"
            >
              <div className="rounded-card border border-border bg-card p-3 shadow-card">
                <p className="px-2.5 pb-2 text-caption font-medium text-muted-foreground">分类</p>
                <nav role="tablist" aria-label="星册分类" className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === ""}
                    onClick={() => setActiveCategory("")}
                    className={cn(
                      "focus-ring flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-meta transition-colors",
                      activeCategory === ""
                        ? "bg-primary font-medium text-primary-foreground"
                        : "text-foreground-soft hover:bg-surface-sunken hover:text-foreground",
                    )}
                  >
                    <span className="truncate">全部</span>
                    {allTotal > 0 ? (
                      <span
                        className={cn(
                          "shrink-0 text-caption tabular-nums",
                          activeCategory === ""
                            ? "text-primary-foreground/80"
                            : "text-muted-foreground",
                        )}
                      >
                        {allTotal}
                      </span>
                    ) : null}
                  </button>
                  {categories.map((cat) => {
                    const selected = activeCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveCategory(selected ? "" : cat.name)}
                        className={cn(
                          "focus-ring flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-meta transition-colors",
                          selected
                            ? "bg-primary font-medium text-primary-foreground"
                            : "text-foreground-soft hover:bg-surface-sunken hover:text-foreground",
                        )}
                      >
                        <span className="min-w-0 truncate">{cat.name}</span>
                        <span
                          className={cn(
                            "shrink-0 text-caption tabular-nums",
                            selected ? "text-primary-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {cat.count}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </aside>

            <div
              className={cn(
                "min-w-0 flex min-h-[560px] flex-col gap-5 transition-opacity duration-150",
                feed.isRefreshing && "opacity-60",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <h2 id="all-series" className="font-display text-h3 font-semibold text-foreground">
                    {searching ? "搜索结果" : activeCategory || "全部星册"}
                  </h2>
                  {feed.total != null ? (
                    <span className="text-caption tabular-nums text-foreground-soft">
                      共 {feed.total} 个
                    </span>
                  ) : null}
                  {searching || activeCategory ? (
                    <button
                      type="button"
                      onClick={() => {
                        setKeyword("");
                        setQuery("");
                        setActiveCategory("");
                      }}
                      className="focus-ring text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                    >
                      重置筛选
                    </button>
                  ) : null}
                </div>

                <div
                  role="group"
                  aria-label="星册排序"
                  className="flex shrink-0 items-center gap-1 rounded-chip border border-border bg-card p-1"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={sort === opt.value}
                      onClick={() => setSort(opt.value)}
                      className={cn(
                        "focus-ring rounded-chip px-2.5 py-1 text-caption font-medium transition-colors",
                        sort === opt.value
                          ? "bg-surface-sunken text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {featured ? (
                <FeaturedSeriesSpotlight item={featured} activeCategory={activeCategory} />
              ) : null}

              {showCategorizedShelves ? (
                categoryShelves.map((shelf) => (
                  <section
                    key={shelf.name}
                    className="rounded-card border border-border bg-card p-5 shadow-card"
                  >
                    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <h3 className="font-display text-h3 font-semibold text-foreground">
                          {shelf.name}
                        </h3>
                        <span className="text-caption tabular-nums text-foreground-soft">
                          共 {shelf.totalCount} 个
                        </span>
                      </div>
                      {shelf.isRealCategory ? (
                        <button
                          type="button"
                          onClick={() => setActiveCategory(shelf.name)}
                          className="focus-ring text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                        >
                          查看全部 →
                        </button>
                      ) : null}
                    </div>
                    <ul
                      data-testid="series-work-grid"
                      className="grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2"
                    >
                      {shelf.items.map((item) => (
                        <SeriesWorkCard key={item.id} item={item} showCategory={false} />
                      ))}
                    </ul>
                  </section>
                ))
              ) : (
                <section
                  aria-labelledby="all-series"
                  className="rounded-card border border-border bg-card p-5 shadow-card"
                >
                  {feed.loading ? (
                    <div
                      role="status"
                      data-testid="series-loading-skeleton"
                      className="grid grid-cols-1 gap-4 md:grid-cols-2"
                    >
                      <span className="sr-only">正在加载星册…</span>
                      {[0, 1, 2, 3].map((i) => (
                        <div
                          key={i}
                          aria-hidden
                          className="flex animate-pulse gap-4 rounded-card border border-border/50 bg-card p-4"
                        >
                          <div className="h-[96px] w-[72px] shrink-0 rounded-[3px] bg-muted" />
                          <div className="flex flex-1 flex-col justify-between py-1">
                            <div>
                              <div className="h-4 w-3/4 rounded bg-muted" />
                              <div className="mt-2 h-3 w-full rounded bg-muted" />
                              <div className="mt-1.5 h-3 w-2/3 rounded bg-muted" />
                            </div>
                            <div className="h-3 w-1/2 rounded bg-muted" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {!feed.loading && feed.error ? (
                    <div className="flex flex-col items-center gap-3">
                      <PageState kind="error" className="w-full" />
                      <Button variant="outline" onClick={feed.reload}>
                        重新加载
                      </Button>
                    </div>
                  ) : null}

                  {!feed.loading && !feed.error && feed.items.length === 0 ? (
                    <p
                      role="status"
                      className="rounded-lg bg-surface-sunken px-4 py-3 text-sm text-muted-foreground"
                    >
                      {searching
                        ? `没有匹配「${query}」的星册，换个关键词试试。`
                        : "该分类下暂无公开星册。"}
                    </p>
                  ) : null}

                  {/*
                   * 网格与「加载更多」同一块渲染，但条件不能只看网格行数：
                   * 首屏第一条会被「精选」抽走，只剩一条时网格是 0 行，可服务端
                   * 明明还有下一页 —— 那样「加载更多」会跟着网格一起消失，
                   * 读者永远翻不到第 2 页。有下一游标就必须给出口。
                   */}
                  {!feed.loading &&
                  !feed.error &&
                  (gridItems.length > 0 || feed.nextCursor || feed.loadMoreError) ? (
                    <>
                      <ul
                        data-testid="series-work-grid"
                        className="grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2"
                      >
                        {gridItems.map((item) => (
                          <SeriesWorkCard
                            key={item.id}
                            item={item}
                            showCategory={!activeCategory}
                          />
                        ))}
                      </ul>

                      {feed.nextCursor ? (
                        <div className="mt-5 flex flex-col items-center gap-2">
                          <Button
                            variant="outline"
                            onClick={feed.loadMore}
                            disabled={feed.loadingMore}
                          >
                            {feed.loadingMore ? "正在加载…" : "加载更多星册"}
                          </Button>
                          {feed.loadMoreError ? (
                            <p role="alert" className="text-meta text-destructive">
                              {feed.loadMoreError}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {!feed.nextCursor && feed.loadMoreError ? (
                        <p role="alert" className="mt-4 text-center text-meta text-destructive">
                          {feed.loadMoreError}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </section>
              )}
            </div>

            <SectionRail
              label="星册侧栏"
              className="lg:top-[calc(var(--shell-header-height)+var(--discover-tabs-height,2.6875rem)+1.5rem)] lg:max-h-[calc(100vh-var(--shell-header-height)-var(--discover-tabs-height,2.6875rem)-2.5rem)]"
            >
              <SeriesPlazaRail
                activeCategory={activeCategory}
                isAuthenticated={isAuthenticated}
                hotSeries={hotSeries}
                bookshelf={bookshelf}
                columnAuthors={columnAuthors}
              />
            </SectionRail>
          </div>
        </>
      )}
    </DiscoverFrame>
  );
}

function FeaturedSeriesSpotlight({
  item,
  activeCategory,
}: {
  item: PublicSeriesSummary;
  activeCategory: string;
}) {
  const author = item.author.displayName?.trim() || `@${item.author.username}`;

  return (
    <section
      aria-label="精选星册推荐"
      className="rounded-card border border-border bg-card p-5 shadow-card"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch">
        <SeriesCover
          stableKey={`${item.id}:${item.slug}`}
          title={item.title}
          coverUrl={item.coverUrl}
          variant="poster"
          className="w-[88px] self-start sm:w-[100px]"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 text-caption font-medium text-accent-strong">
            {activeCategory ? (
              <span>{activeCategory} · 精选推荐</span>
            ) : (
              <>
                <span>精选推荐</span>
                {item.category ? (
                  <>
                    <span aria-hidden className="text-muted-foreground/50">
                      ·
                    </span>
                    <span>{item.category}</span>
                  </>
                ) : null}
              </>
            )}
          </div>
          <h2 className="mt-1.5 font-display text-h2 font-semibold text-foreground">
            <Link
              to={`/series/${encodeURIComponent(item.id)}`}
              className="focus-ring transition-colors hover:text-accent-strong"
            >
              {item.title}
            </Link>
          </h2>
          {item.description ? (
            <p className="mt-2 line-clamp-2 text-meta leading-6 text-foreground-soft">
              {item.description}
            </p>
          ) : null}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
              <span>{author}</span>
              {item.chapterCount > 0 ? (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {item.chapterCount} 章
                </span>
              ) : null}
              {typeof item.subscriberCount === "number" && item.subscriberCount > 0 ? (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {item.subscriberCount} 订阅
                </span>
              ) : null}
            </div>
            <Link
              to={`/series/${encodeURIComponent(item.id)}`}
              className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
            >
              开始阅读
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function SeriesPlazaRail({
  activeCategory,
  isAuthenticated,
  hotSeries,
  bookshelf,
  columnAuthors,
}: {
  activeCategory: string;
  isAuthenticated: boolean;
  hotSeries: PublicSeriesSummary[];
  bookshelf: BookshelfCard[];
  columnAuthors: AuthorRankItem[];
}) {
  const hotSlots = Array.from({ length: 5 }, (_, idx) => hotSeries[idx] ?? null);
  const authorSlots = Array.from({ length: 5 }, (_, idx) => columnAuthors[idx] ?? null);
  const showBookshelf = !activeCategory && isAuthenticated && bookshelf.length > 0;

  return (
    <div className="rounded-card border border-border bg-card p-4 shadow-card">
      <section aria-label={activeCategory ? `${activeCategory}热门` : "热门星册榜"}>
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 shrink-0 text-accent-strong" aria-hidden />
          <h2 className="text-h3 font-semibold text-foreground">
            {activeCategory ? `${activeCategory}热门` : "热门星册榜"}
          </h2>
        </div>
        <ol className="mt-2.5 divide-y divide-border/50">
          {hotSlots.map((item, idx) => (
            <li key={item ? item.id : `hot-empty-${idx}`} className="py-1.5 first:pt-0 last:pb-0">
              {item ? (
                <Link
                  to={`/series/${encodeURIComponent(item.id)}`}
                  className="group focus-ring flex items-center gap-2.5"
                >
                  <span
                    className={cn(
                      "w-4 shrink-0 text-right text-caption font-semibold tabular-nums",
                      idx < 3 ? "text-accent-strong" : "text-muted-foreground",
                    )}
                  >
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-meta font-medium text-foreground transition-colors group-hover:text-accent-strong">
                    {item.title}
                  </span>
                  <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                    {item.chapterCount} 章
                  </span>
                </Link>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="w-4 shrink-0 text-right text-caption tabular-nums text-muted-foreground/35">
                    {idx + 1}
                  </span>
                  <span className="text-caption text-muted-foreground/45">虚位以待</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <div className="-mx-4 mt-4 border-t border-border-strong/35 px-4 pt-4">
        {showBookshelf ? (
          <section aria-label="我的书架">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-h3 font-semibold text-foreground">我的书架</h2>
              <Link
                to="/me/bookshelf"
                className="focus-ring text-caption text-muted-foreground transition-colors hover:text-accent-strong"
              >
                全部 →
              </Link>
            </div>
            <ul className="mt-2.5 divide-y divide-border/50">
              {bookshelf.slice(0, 5).map((item) => (
                <li key={item.id} className="py-1.5 first:pt-0 last:pb-0">
                  <Link
                    to={`/series/${encodeURIComponent(item.id)}`}
                    className="group focus-ring flex items-center justify-between gap-2"
                  >
                    <span className="min-w-0 flex-1 truncate text-meta font-medium text-foreground transition-colors group-hover:text-accent-strong">
                      {item.title}
                    </span>
                    {item.authorName ? (
                      <span className="shrink-0 text-caption text-muted-foreground">
                        {item.authorName}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section aria-label={activeCategory ? `${activeCategory}专栏作者` : "专栏作者"}>
            <h2 className="text-h3 font-semibold text-foreground">
              {activeCategory ? `${activeCategory}专栏作者` : "专栏作者"}
            </h2>
            <ul className="mt-2.5 divide-y divide-border/50">
              {authorSlots.map((author, idx) => (
                <li
                  key={author ? author.username : `author-empty-${idx}`}
                  className="py-1.5 first:pt-0 last:pb-0"
                >
                  {author ? (
                    <Link
                      to={`/u/${encodeURIComponent(author.username)}`}
                      className="group focus-ring flex items-center justify-between gap-2.5"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-caption font-medium text-foreground">
                          {author.displayName.slice(0, 1)}
                        </span>
                        <span className="truncate text-meta font-medium text-foreground transition-colors group-hover:text-accent-strong">
                          {author.displayName}
                        </span>
                      </span>
                      <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                        {author.count} 个星册
                      </span>
                    </Link>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="h-6 w-6 shrink-0 rounded-full border border-dashed border-border/80"
                      />
                      <span className="text-caption text-muted-foreground/45">虚位以待</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
