import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bookmark, Heart, MessageSquare } from "lucide-react";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { Button, buttonVariants } from "@/components/ui/button";
import { ApiError } from "@/api/client";
import { discoverApi } from "@/api/discover/discover.api";
import type { DiscoverInput, DiscoverSort } from "@/api/discover/discover.types";
import type { ContentSummary } from "@/api/common.types";
import type { TopicCreatorSummary, TopicSummary } from "@/api/topics/topics.types";
import { topicsApi } from "@/api/topics/topics.api";
import { PageState } from "@/components/shared/PageState";
import { SectionRail } from "@/components/layout";
import { sectionActionClassName } from "@/components/shared/PageSection";
import { DiscoverFrame } from "@/features/discover/components/DiscoverFrame";
import { DiscoverSortControl, type DiscoverSortOption } from "@/features/discover/components/DiscoverSortControl";
import { DiscoverTopicFilter } from "@/features/discover/components/DiscoverTopicFilter";
import { DiscoverListItem } from "@/features/discover/components/DiscoverListItem";
import { RankedList } from "@/features/discover/components/RankedList";
import { DiscoverReadingSheet } from "@/features/discover/components/DiscoverReadingSheet";
import { cn } from "@/lib/cn";
/* `discover.css` 由 DiscoverFrame 引入（四页共用，含吸顶样式）。 */

const itemKey = (item: ContentSummary) => `${item.objectType ?? ""}:${item.id}`;

/*
 * 榜单三榜（2026-12-08 P0 数据架构修正）：三榜各自独立取数，不再共用一条
 * 混合流——一条 limit 20 的混流里文章/动态两组榜互相挤占配额，混流第 21 条
 * 之后的文章永远进不了榜。榜单封顶 Top N：名次天然有边界，「加载更多」随之
 * 退场（hot 快照本来就没有游标，latest 口径能翻页的"榜"不是榜）。
 */
const RANK_OBJECT_TYPES = ["ARTICLE", "MOMENT", "SERIES"] as const;
type RankObjectType = (typeof RANK_OBJECT_TYPES)[number];
const RANK_BOARD_LIMIT = 20;
const RANK_INITIAL_VISIBLE = 10;
type BoardState = { items: ContentSummary[]; loading: boolean; error: boolean };
const EMPTY_BOARD: BoardState = { items: [], loading: true, error: false };

/*
 * 榜单页的排序口径子集：精选是编辑池、兴趣是私人口味，都不是"榜"。
 */
const RANK_SORT_OPTIONS = [
  ["hot", "最热"],
  ["latest", "最新"],
] as const;

/*
 * 榜分组：一份「观测档案」(2026-12-08 视觉重做)。
 *
 * 上一版用 PageSection 套卡片 + sunken 色带 + 蓝竖条 + 计数 chip，用户反馈
 * 「没太大变化」——因为那一版只是给三张同款表换了层壳。现在栏头是宋体报头
 * （与「今日精选」同一种 voice）+ 一条刻度线，主刻度压在标题起点成为整栏的
 * 对齐轴；前三名放大成全栏唯一的蓝，其余安静下来。样式集中在 discover.css
 * 的 `.rank-board*`，语义结构（section/h2/ol/li/button）完全保留。
 *
 * 空态不是一句孤零零的「还没有内容」：说清什么会来，再给一条能走的路。
 * 组级 loading/error/retry 不变——一块挂了不拖垮其它块（三组相互独立）。
 */
function RankGroup({
  id,
  title,
  label,
  emptyText,
  emptyHint,
  emptyAction,
  items,
  onToggleExpand,
  loading = false,
  error = false,
  onRetry,
  featuredLead = false,
  initialVisible = RANK_INITIAL_VISIBLE,
  multilineLines,
}: {
  id: string;
  title: string;
  label: string;
  emptyText: string;
  emptyHint?: string;
  emptyAction?: ReactNode;
  items: ContentSummary[];
  onToggleExpand: (item: ContentSummary) => void;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  featuredLead?: boolean;
  initialVisible?: number;
  multilineLines?: 1 | 2 | 3;
}) {
  const [expanded, setExpanded] = useState(false);
  const canCollapse = items.length > initialVisible;
  const visibleItems = canCollapse && !expanded ? items.slice(0, initialVisible) : items;
  const leadItem = featuredLead && visibleItems.length > 0 ? visibleItems[0] : null;
  const restItems = leadItem ? visibleItems.slice(1) : visibleItems;

  return (
    <section aria-labelledby={id} className="rank-board">
      <div className="rank-board__head">
        <h2 id={id} className="rank-board__title font-display">
          {title}
        </h2>
        <span className="rank-board__count">
          {loading ? "读取中" : `${items.length} 条`}
        </span>
      </div>
      <div className="rank-board__scale" aria-hidden="true" />
      <div className="rank-board__body">
        {loading ? (
          <div role="status" className="rank-board__skeleton">
            <span className="sr-only">正在加载…</span>
            <span className="rank-board__skeleton-line" />
            <span className="rank-board__skeleton-line" />
            <span className="rank-board__skeleton-line" />
          </div>
        ) : error ? (
          <div className="rank-board__error">
            <p role="status" className="text-meta text-foreground-soft">
              {title}暂时无法加载。
            </p>
            <Button variant="outline" onClick={onRetry} className="px-4">
              重试
            </Button>
          </div>
        ) : items.length > 0 ? (
          <>
            {leadItem ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => onToggleExpand(leadItem)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onToggleExpand(leadItem);
                  }
                }}
                className="rank-lead focus-ring"
                aria-label={`第 1 名：${leadItem.title}`}
              >
                <div className="min-w-0 flex-1">
                  <span className="rank-lead__eyebrow">01 · 头版精选</span>
                  <h3 className="rank-lead__title">{leadItem.title}</h3>
                  {leadItem.summary ? (
                    <p className="rank-lead__summary">{leadItem.summary}</p>
                  ) : null}
                  <p className="rank-row__meta mt-2.5 flex flex-wrap items-center gap-x-1.5">
                    {leadItem.authorName ? <span>{leadItem.authorName}</span> : null}
                    {leadItem.updatedAt ? (
                      <>
                        {leadItem.authorName ? <span aria-hidden>·</span> : null}
                        <time
                          dateTime={leadItem.updatedAt}
                          title={formatDateTime(leadItem.updatedAt) ?? undefined}
                        >
                          {formatRelativeTime(leadItem.updatedAt) ?? leadItem.updatedAt}
                        </time>
                      </>
                    ) : null}
                    {leadItem.likeCount ? (
                      <>
                        <span aria-hidden>·</span>
                        <span className="rank-row__heat">
                          <Heart className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {leadItem.likeCount}
                          <span className="sr-only"> 赞</span>
                        </span>
                      </>
                    ) : null}
                  </p>
                </div>
                {leadItem.cover ? (
                  <img
                    src={leadItem.cover}
                    alt=""
                    className="rank-lead__cover hidden sm:block"
                    loading="lazy"
                  />
                ) : null}
              </div>
            ) : null}
            {restItems.length > 0 ? (
              <RankedList
                items={restItems}
                onToggleExpand={onToggleExpand}
                label={label}
                startRank={leadItem ? 2 : 1}
                multilineLines={multilineLines}
              />
            ) : null}
          </>
        ) : (
          <div role="status" className="rank-board__empty">
            <p className="rank-board__empty-title">{emptyText}</p>
            {emptyHint ? <p className="rank-board__empty-hint">{emptyHint}</p> : null}
            {emptyAction}
          </div>
        )}
      </div>
      {!loading && !error && canCollapse ? (
        <div className="rank-board__footer">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rank-board__toggle focus-ring"
          >
            {expanded ? "收起" : `展开全部 ${items.length} 条`}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function SeriesRankShowcase({
  items,
  loading,
  error,
  onRetry,
  onToggleExpand,
}: {
  items: ContentSummary[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onToggleExpand: (item: ContentSummary) => void;
}) {
  if (loading) {
    return (
      <section aria-labelledby="rank-series" className="rank-board">
        <div className="rank-board__head">
          <h2 id="rank-series" className="rank-board__title font-display">
            星册榜
          </h2>
          <span className="rank-board__count">读取中</span>
        </div>
        <div className="rank-board__scale" aria-hidden="true" />
        <div className="rank-board__body">
          <div role="status" className="rank-board__skeleton">
            <span className="sr-only">正在加载…</span>
            <span className="rank-board__skeleton-line" />
            <span className="rank-board__skeleton-line" />
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-labelledby="rank-series" className="rank-board">
        <div className="rank-board__head">
          <h2 id="rank-series" className="rank-board__title font-display">
            星册榜
          </h2>
        </div>
        <div className="rank-board__scale" aria-hidden="true" />
        <div className="rank-board__body">
          <div className="rank-board__error">
            <p role="status" className="text-meta text-foreground-soft">
              星册榜暂时无法加载。
            </p>
            <Button variant="outline" onClick={onRetry} className="px-4">
              重试
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section
        aria-labelledby="rank-series"
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed border-border bg-surface-sunken/40 px-5 py-4"
      >
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="rank-series" className="font-display text-h3 font-semibold text-foreground">
            星册榜
          </h2>
          <p className="text-meta text-foreground-soft">
            当一本星册开始被订阅，它就会出现在这里。
          </p>
        </div>
        <Link to="/series" className={sectionActionClassName}>
          去看看星册 →
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="rank-series" className="rank-board">
      <div className="rank-board__head">
        <h2 id="rank-series" className="rank-board__title font-display">
          星册榜
        </h2>
        <span className="rank-board__count">{items.length} 条</span>
      </div>
      <div className="rank-board__scale" aria-hidden="true" />
      <div className="p-5">
        <ol aria-label="星册榜" className="grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => (
            <li key={`${item.objectType ?? ""}:${item.id}`}>
              <button
                type="button"
                onClick={() => onToggleExpand(item)}
                className="focus-ring flex h-full w-full flex-col rounded-md border border-border/80 bg-card p-4 text-left transition-colors hover:border-accent-line hover:bg-surface-sunken/40"
              >
                <span className="text-caption font-semibold tabular-nums text-accent-strong">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-1.5 line-clamp-2 text-card font-medium text-foreground">
                  {item.title}
                </h3>
                <p className="mt-auto flex items-center justify-between gap-2 pt-3 text-caption text-foreground-soft">
                  <span className="truncate">{item.authorName ?? "社区创作者"}</span>
                  {item.subscriberCount ? (
                    <span className="shrink-0 tabular-nums">{item.subscriberCount} 订阅</span>
                  ) : null}
                </p>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function DiscoverFeedSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="page-state-loading"
      className="flex flex-col gap-4"
    >
      <span className="sr-only">正在加载…</span>
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="animate-pulse border-b border-border py-8 last:border-0">
          <div className="mb-2 h-5 w-2/3 rounded-chip bg-muted" />
          <div className="mb-1 h-4 w-full rounded-chip bg-muted" />
          <div className="h-4 w-5/6 rounded-chip bg-muted" />
          <div className="mt-3 h-3 w-40 rounded-chip bg-muted" />
        </div>
      ))}
    </div>
  );
}

/*
 * `title` / `description` 可覆写：榜单页（/rank）2026-12-08 起整页复用这条
 * 发现流——用户拍板"直接沿用文章 Tab 的东西"，不再自创榜单结构。
 *
 * `variant="ranking"`（2026-12-08 P0 定稿）：榜单是独立的数据架构——三榜
 * （文章/动态/系列）各自发 type 请求、封顶 Top N、口径收敛为 最热|最新；
 * 混合流 effect 与无限滚动在榜单变体下不运行。文章/动态不再从混流 filter
 * （一条 limit 20 的混流让两组榜互相挤占配额）。话题筛选只传给文章榜。
 *
 * 2026-12-14：`variant="ranking"` 的落点是 /rank（TopicsPage），`/topics`
 * 已还给话题目录页——本注释此前还把榜单写在 /topics 上，与路由相反。
 */
export function DiscoverPage({
  title = "发现",
  description = "顺着话题，把下一篇想读完的文章找出来。",
  variant = "feed",
}: {
  title?: string;
  description?: string;
  variant?: "feed" | "ranking";
} = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const topic = searchParams.get("topic") ?? "";
  const rawType = searchParams.get("type");
  const parsedType: DiscoverInput["type"] =
    rawType === "ARTICLE" || rawType === "SERIES" || rawType === "MOMENT" ? rawType : undefined;
  /*
   * 话题只归类文章：后端 `listDiscoverFiltered` 在带 topic 时硬编码
   * `object_type = 'ARTICLE'`（话题关联表只有 `article_topic`），所以
   * `?topic=x&type=MOMENT` 永远返回空列表。
   *
   * 2026-12-14 修正：这种情况过去是「静默改写」——type 被置空、URL 里的 type
   * 还会被一个 effect 悄悄删掉，用户明明在「星册」Tab 选了话题，页面无声变成
   * 「话题内的文章」，自己的选择被系统抹掉且没有任何解释。现在口径明确写成
   * ARTICLE，并在列表上方给一条可读的说明与出口；URL 保持原样，分享出去的
   * 链接不会把同一个无效组合再带给别人。
   */
  const topicOverridesType = Boolean(topic) && (parsedType === "MOMENT" || parsedType === "SERIES");
  const type: DiscoverInput["type"] = topicOverridesType ? "ARTICLE" : parsedType;
  const rawSort = searchParams.get("sort");
  /* URL 里的 sort 只认已知值；未知值当最新（不把拼错的参数显示成另一种排序）。 */
  /*
   * 「兴趣」对游客是有身份门槛的一档（后端无 viewer 时回 AUTH_REQUIRED）。
   * 2026-12-14 复查确认：这一档**保留**在排序条里，因为页面为它配了明确的
   * 「登录后查看兴趣相关 / 去登录」空态——这是被读懂的权限，不是静默失败。
   * （隐藏它反而让游客找不到这个功能，且会让 deep link 与 UI 不一致。）
   */
  const sort: DiscoverSort =
    rawSort === "featured" || rawSort === "interest" || rawSort === "hot" ? rawSort : "latest";
  const discoverInput = useCallback(
    (cursor?: string): DiscoverInput => {
      const input: DiscoverInput = { limit: 20 };
      if (cursor) input.cursor = cursor;
      if (topic) input.topic = topic;
      if (type) input.type = type;
      if (sort !== "latest") input.sort = sort;
      return input;
    },
    [topic, type, sort],
  );
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [topicsError, setTopicsError] = useState(false);
  const [hotArticles, setHotArticles] = useState<ContentSummary[]>([]);
  const [relatedCreators, setRelatedCreators] = useState<TopicCreatorSummary[]>([]);
  const [items, setItems] = useState<ContentSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  /*
   * 话题 slug 失效（被删/改名/拼错）时后端回 404，而不是 200 空列表。
   * 2026-11-26：过去这种情况会掉进通用 error 分支，显示"加载失败，请稍后再试"，
   * 而唯一的按钮是"重新加载"——重试的是同一个坏 URL，永远失败，页面成了死路。
   * 单独记一个状态，给它一条能走掉的出口（清掉 topic 回全部话题）。
   */
  const [missingTopic, setMissingTopic] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Sheet state for reading panel
  const [selectedItem, setSelectedItem] = useState<ContentSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const requestVersion = useRef(0);
  /* 无限滚动哨兵：列表末尾进入视口（含 240px 预取）就接下一页。 */
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const boardVersion = useRef<Record<RankObjectType, number>>({
    ARTICLE: 0,
    MOMENT: 0,
    SERIES: 0,
  });
  const [rankBoards, setRankBoards] = useState<Record<RankObjectType, BoardState>>({
    ARTICLE: EMPTY_BOARD,
    MOMENT: EMPTY_BOARD,
    SERIES: EMPTY_BOARD,
  });
  const [rankRetry, setRankRetry] = useState<Record<RankObjectType, number>>({
    ARTICLE: 0,
    MOMENT: 0,
    SERIES: 0,
  });

  /*
   * 单榜取数（P0：三榜独立，不再共用混流）。话题筛选只归类文章（后端带
   * topic 硬编码 ARTICLE），所以 topic 只传给文章榜；排序口径跟随全局排序条
   * （hot 对 SERIES 的排序键是订阅数）。boardVersion 挡快速切口径时的乱序回填。
   */
  const loadBoard = useCallback(
    (objectType: RankObjectType) => {
      const version = ++boardVersion.current[objectType];
      setRankBoards((previous) => ({
        ...previous,
        [objectType]: { ...previous[objectType], loading: true, error: false },
      }));
      const input: DiscoverInput = { type: objectType, limit: RANK_BOARD_LIMIT };
      if (topic && objectType === "ARTICLE") input.topic = topic;
      if (sort !== "latest") input.sort = sort;
      discoverApi
        .getDiscover(input)
        .then((page) => {
          if (version !== boardVersion.current[objectType]) return;
          setRankBoards((previous) => ({
            ...previous,
            [objectType]: { items: page.items ?? [], loading: false, error: false },
          }));
        })
        .catch(() => {
          if (version !== boardVersion.current[objectType]) return;
          setRankBoards((previous) => ({
            ...previous,
            [objectType]: { items: [], loading: false, error: true },
          }));
        });
    },
    [sort, topic],
  );

  useEffect(() => {
    if (variant !== "ranking") return;
    loadBoard("ARTICLE");
  }, [variant, loadBoard, rankRetry.ARTICLE]);
  useEffect(() => {
    if (variant !== "ranking") return;
    loadBoard("MOMENT");
  }, [variant, loadBoard, rankRetry.MOMENT]);
  useEffect(() => {
    if (variant !== "ranking") return;
    loadBoard("SERIES");
  }, [variant, loadBoard, rankRetry.SERIES]);

  const openReadingSheet = useCallback((item: ContentSummary) => {
    setSelectedItem(item);
    setSheetOpen(true);
  }, []);

  useEffect(() => {
    if (variant !== "feed") return;
    let active = true;
    discoverApi
      .getDiscover({ type: "ARTICLE", sort: "hot", limit: 5 })
      .then((page) => {
        if (active) setHotArticles(page.items ?? []);
      })
      .catch(() => {
        if (active) setHotArticles([]);
      });
    return () => {
      active = false;
    };
  }, [variant]);

  useEffect(() => {
    if (variant !== "feed" || topics.length === 0) return;
    const targetSlug =
      topic || (topics.find((item) => (item.contentCount ?? 0) > 0) ?? topics[0])?.slug;
    if (!targetSlug) return;
    let active = true;
    topicsApi
      .getTopicCreators(targetSlug, 5)
      .then((data) => {
        if (active) setRelatedCreators(data ?? []);
      })
      .catch(() => {
        if (active) setRelatedCreators([]);
      });
    return () => {
      active = false;
    };
  }, [variant, topic, topics]);

  useEffect(() => {
    let active = true;
    topicsApi
      .getTopics()
      .then((data) => {
        if (active) setTopics(data);
      })
      .catch(() => {
        if (active) setTopicsError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const changeFilter = (key: "topic", value: string) => {
    const current = topic;
    if (current === value) return;
    // Invalidate pending pagination immediately, before the next effect runs.
    requestVersion.current += 1;
    setLoading(true);
    setItems([]);
    setNextCursor(null);
    setLoadingMore(false);
    setLoadMoreError(null);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  };

  const changeSort = (next: DiscoverSortOption) => {
    if (next === sort) return;
    requestVersion.current += 1;
    setLoading(true);
    setItems([]);
    setNextCursor(null);
    setLoadingMore(false);
    setLoadMoreError(null);
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next === "latest") params.delete("sort");
      else params.set("sort", next);
      return params;
    });
  };

  const loadMore = useCallback(async () => {
    if (loadingMore || !nextCursor) return;
    const version = requestVersion.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await discoverApi.getDiscover(discoverInput(nextCursor));
      if (version !== requestVersion.current) return;
      setItems((previous) => {
        const seen = new Set(previous.map((item) => `${item.objectType ?? ""}:${item.id}`));
        const fresh = (page.items ?? []).filter((item) => {
          const key = `${item.objectType ?? ""}:${item.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return [...previous, ...fresh];
      });
      setNextCursor(page.nextCursor ?? null);
    } catch (err) {
      if (version !== requestVersion.current) return;
      if (err instanceof ApiError && err.problem.status === 400) {
        setNextCursor(null);
        setLoadMoreError("分页链接无效，请刷新页面从第一页重新浏览。");
      } else {
        setLoadMoreError("加载更多失败，请重试。");
      }
    } finally {
      if (version === requestVersion.current) setLoadingMore(false);
    }
  }, [loadingMore, nextCursor, discoverInput]);

  /*
   * 滑动到底自动加载（2026-12-08，用户："这个按钮就不要了，改成滑动到底自动加载"）。
   *
   * 哨兵是列表末尾的一个状态行，不是按钮：进视口就接下一页，加载中显示一行
   * 「正在加载…」，没有下一页时整行消失。rootMargin 240px 是预取——滚到真正
   * 看见空白之前下一页已经在路上；`fired` 保证一个 observer 实例只触发一次，
   * 真正的防重复仍由 loadMore 内部的 loadingMore/cursor 守卫负责。
   *
   * 依赖里带上 loadingMore / nextCursor：一页加载完、cursor 推进后 observer 会
   * 重建，若哨兵仍留在视口内（首屏内容不足一屏）就继续接下一页，直到填满或
   * 服务端说没有更多。筛选/排序切页时 requestVersion + items 清空会自然停掉。
   */
  useEffect(() => {
    if (loading || error || needsLogin || missingTopic || !nextCursor || loadingMore) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    let fired = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (fired || !entries.some((entry) => entry.isIntersecting)) return;
        fired = true;
        void loadMore();
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loading, error, needsLogin, missingTopic, nextCursor, loadingMore, loadMore]);

  useEffect(() => {
    /* 榜单变体不吃这条混合流（三榜各自独立取数），让加载态归位。 */
    if (variant === "ranking") {
      setLoading(false);
      return;
    }
    let active = true;
    const version = ++requestVersion.current;
    setLoading(true);
    setError(false);
    setNeedsLogin(false);
    setMissingTopic(false);
    setItems([]);
    setNextCursor(null);
    setLoadingMore(false);
    setLoadMoreError(null);
    discoverApi
      .getDiscover(discoverInput())
      .then((page) => {
        if (!active || version !== requestVersion.current) return;
        setItems(page.items ?? []);
        setNextCursor(page.nextCursor ?? null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active || version !== requestVersion.current) return;
        if (
          err instanceof ApiError &&
          (err.problem.status === 401 || err.problem.code === "AUTH_REQUIRED")
        ) {
          setNeedsLogin(true);
        } else if (
          err instanceof ApiError &&
          topic &&
          (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
        ) {
          setMissingTopic(true);
        } else {
          setError(true);
        }
        setLoading(false);
      });
    return () => {
      active = false;
      requestVersion.current += 1;
    };
    /*
     * `topic` 进依赖数组是因为 catch 里要区分"话题 slug 失效（404）"与其它失败；
     * 它和 `discoverInput` 同源变化，不会多跑一次请求。
     */
  }, [reloadKey, discoverInput, topic]);

  const isFiltered = Boolean(topic || type || sort !== "latest");
  /*
   * 2026-12-07 IA 收敛：话题筛选收进全局排序条右端的「筛选」Modal，左轨撤销。
   * 动态流不渲染筛选入口——话题只归类文章（后端带 topic 硬编码 ARTICLE），
   * 在动态 Tab 上开一扇"按话题筛"的门只会把读者领进另一个列表。
   */
  const showTopicFilter = parsedType !== "MOMENT";

  return (
    <DiscoverFrame
      title={title}
      description={description}
      /* 排序是列表级工具，挂在分类 Tab 行的右端（`lg` 起绝对定位到那里）。
         榜单页口径收敛为 最热|最新：精选是编辑池、兴趣是私人口味，都不是"榜"。 */
      actions={
        <DiscoverSortControl
          sort={sort}
          onSortChange={changeSort}
          options={variant === "ranking" ? RANK_SORT_OPTIONS : undefined}
          childrenClassName={variant === "feed" ? "lg:hidden" : undefined}
        >
          {showTopicFilter ? (
            <DiscoverTopicFilter
              topics={topics}
              activeTopic={topic}
              onTopicChange={(value) => changeFilter("topic", value)}
              topicsError={topicsError}
            />
          ) : null}
        </DiscoverSortControl>
      }
    >
        {/*
         * 2026-12-07：侧栏撤销后内容单列全宽（1200px 外壳）。列表行宽与旧右列
         * 一致起点不变；筛选入口在吸顶栏里，滚动后仍然可达。
         *
         * 2026-12-08 栏宽修正（用户："这些地方的留白好像没啥意义"）：行是全宽
         * 1200px，但标题/摘要都是短文本，实际只占左边 ~300px，每行右侧 2/3 是
         * 一片没有承担任何功能的死白。feed 变体收进 56rem（896px，对应旧双列
         * 时代 891px 的"标题+两行摘要"舒适行宽）并居中——留白对称了，阅读线
         * 是明确的。ranking 变体是三栏榜，仍要吃满全宽。
         */}
        <div
          className={cn(
            "min-w-0",
            variant === "feed" &&
              topics.length > 0 &&
              !missingTopic &&
              !error &&
              "lg:grid lg:grid-cols-[minmax(0,1fr)_var(--rail-info)] lg:items-start lg:gap-8",
          )}
          aria-label="发现内容"
          aria-busy={loading || loadingMore}
        >
          <div className="min-w-0">
          {/*
           * 「话题 + 星册/动态」的唯一提示。这段组合在数据模型上不成立
           * （话题表只关联文章），页面按「该话题内的文章」展示，但必须说出来
           * ——过去它被静默改写，读者只会觉得自己选的东西丢了。
           * 出口是清掉话题（保留原来的分类），而不是让人退回上一页。
           */}
          {topicOverridesType ? (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-border bg-surface-sunken/60 px-4 py-3 text-meta text-foreground-soft"
            >
              <span>
                话题只归类文章：「{topics.find((item) => item.slug === topic)?.name ?? topic}
                」里没有{parsedType === "SERIES" ? "星册" : "此刻"}，下面展示的是该话题下的文章。
              </span>
              <button
                type="button"
                onClick={() => changeFilter("topic", "")}
                className="focus-ring rounded-sm font-medium text-accent-strong hover:underline"
              >
                清除话题，看全部{parsedType === "SERIES" ? "星册" : "此刻"}
              </button>
            </div>
          ) : null}
          {variant === "feed" &&
          !topic &&
          sort !== "hot" &&
          hotArticles.length > 0 &&
          !error &&
          !needsLogin &&
          !missingTopic ? (
            <section
              aria-labelledby="discover-hot-articles"
              className="mb-6 rounded-card border border-border bg-card p-5 shadow-card"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2
                  id="discover-hot-articles"
                  className="font-display text-h3 font-semibold text-foreground"
                >
                  热门文章
                </h2>
                <span className="text-caption text-foreground-soft">社区近期最受关注</span>
              </div>
              <div className="mt-4">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openReadingSheet(hotArticles[0])}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openReadingSheet(hotArticles[0]);
                    }
                  }}
                  className="rank-lead focus-ring !m-0"
                  aria-label={`第 1 名：${hotArticles[0].title}`}
                >
                  <div className="min-w-0 flex-1">
                    <span className="rank-lead__eyebrow">01 · 头版精选</span>
                    <h3 className="rank-lead__title">{hotArticles[0].title}</h3>
                    {hotArticles[0].summary ? (
                      <p className="rank-lead__summary">{hotArticles[0].summary}</p>
                    ) : null}
                    <p className="rank-row__meta mt-2.5 flex flex-wrap items-center gap-x-1.5">
                      {hotArticles[0].authorName ? (
                        <span>{hotArticles[0].authorName}</span>
                      ) : null}
                      {hotArticles[0].updatedAt ? (
                        <>
                          {hotArticles[0].authorName ? <span aria-hidden>·</span> : null}
                          <time
                            dateTime={hotArticles[0].updatedAt}
                            title={formatDateTime(hotArticles[0].updatedAt) ?? undefined}
                          >
                            {formatRelativeTime(hotArticles[0].updatedAt) ??
                              hotArticles[0].updatedAt}
                          </time>
                        </>
                      ) : null}
                      {typeof hotArticles[0].likeCount === "number" ? (
                        <>
                          <span aria-hidden>·</span>
                          <span className="rank-row__heat">
                            <Heart
                              className={cn(
                                "h-3 w-3 shrink-0",
                                hotArticles[0].liked && "fill-current text-accent-strong",
                              )}
                              aria-hidden="true"
                            />
                            {hotArticles[0].likeCount}
                            <span className="sr-only"> 赞</span>
                          </span>
                        </>
                      ) : null}
                      {typeof hotArticles[0].commentCount === "number" ? (
                        <>
                          <span aria-hidden>·</span>
                          <span className="rank-row__heat">
                            <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {hotArticles[0].commentCount}
                            <span className="sr-only"> 评论</span>
                          </span>
                        </>
                      ) : null}
                      {hotArticles[0].bookmarked === true ? (
                        <>
                          <span aria-hidden>·</span>
                          <span className="rank-row__heat text-accent-strong" title="已收藏">
                            <Bookmark className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
                            <span className="sr-only">已收藏</span>
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  {hotArticles[0].cover ? (
                    <img
                      src={hotArticles[0].cover}
                      alt=""
                      className="rank-lead__cover hidden sm:block"
                      loading="lazy"
                    />
                  ) : null}
                </div>
                {hotArticles.length > 1 ? (
                  <ol
                    aria-label="热门文章"
                    className="mt-4 grid list-none grid-cols-1 gap-x-6 p-0 sm:grid-cols-2"
                  >
                    {hotArticles.slice(1, 5).map((item, idx) => (
                      <li
                        key={`${item.objectType ?? ""}:${item.id}`}
                        className="border-t border-border/70"
                      >
                        <button
                          type="button"
                          onClick={() => openReadingSheet(item)}
                          className="focus-ring group flex w-full items-baseline gap-3 py-3 text-left transition-colors hover:bg-surface-sunken/40"
                        >
                          <span
                            className={cn(
                              "w-5 shrink-0 text-right text-meta font-semibold tabular-nums",
                              idx < 2 ? "text-accent-strong" : "text-foreground-soft",
                            )}
                          >
                            {idx + 2}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-card font-medium text-foreground transition-colors group-hover:text-accent-strong">
                              {item.title}
                            </h3>
                            <p className="mt-0.5 flex items-center gap-x-1.5 truncate text-caption text-foreground-soft">
                              {item.authorName ? <span>{item.authorName}</span> : null}
                              {typeof item.likeCount === "number" ? (
                                <>
                                  {item.authorName ? <span aria-hidden>·</span> : null}
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <Heart
                                      className={cn(
                                        "h-3 w-3 shrink-0",
                                        item.liked && "fill-current text-accent-strong",
                                      )}
                                      aria-hidden="true"
                                    />
                                    {item.likeCount}
                                  </span>
                                </>
                              ) : null}
                              {typeof item.commentCount === "number" ? (
                                <>
                                  <span aria-hidden>·</span>
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    {item.commentCount}
                                  </span>
                                </>
                              ) : null}
                              {item.bookmarked === true ? (
                                <>
                                  <span aria-hidden>·</span>
                                  <span
                                    className="inline-flex items-center text-accent-strong"
                                    title="已收藏"
                                  >
                                    <Bookmark
                                      className="h-3 w-3 shrink-0 fill-current"
                                      aria-hidden="true"
                                    />
                                  </span>
                                </>
                              ) : null}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </div>
            </section>
          ) : null}
          {variant !== "ranking" && loading && <DiscoverFeedSkeleton />}
          {!loading && needsLogin && (
            <div className="section-gap-tight">
              <PageState
                kind="empty"
                title="登录后查看兴趣相关"
                description="按你选择的探索方向筛选公开文章。"
              />
              <div className="text-center">
                <Link to="/login" className={cn(buttonVariants({ variant: "accent" }))}>
                  去登录
                </Link>
              </div>
            </div>
          )}
          {!loading && missingTopic && (
            <div className="section-gap-tight">
              <PageState
                kind="empty"
                title="这个话题不存在或已下线"
                description="链接里的话题可能已被删除或改了名。清掉筛选就能回到全部内容。"
              />
              <div className="text-center">
                <Button variant="outline" onClick={() => changeFilter("topic", "")}>
                  回到全部话题
                </Button>
              </div>
            </div>
          )}
          {!loading && error && (
            <div className="section-gap-tight">
              <PageState kind="error" />
              <div className="text-center">
                <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                  重新加载
                </Button>
              </div>
            </div>
          )}
          {/*
           * 「精选」读的是编辑精选池（featured_content 表），池子空的时候后端照样回
           * 200 + 0 条。过去这跟"真的没有内容"共用一套空态文案，用户只会看到
           * "暂无符合筛选条件的内容 / 试试其他话题"，越试越空。这里单列一条，
           * 并把出口指向"最新"（话题保留，不会把用户筛到别的池子里去）。
           *
           * 榜单变体（variant="ranking"）不吃这条空态：混合流在榜单变体下不运行，
           * items 恒为空，这个通用空态会永远命中、插到三榜上方（2026-12-08 修复，
           * 用户截图红框："这是什么"）。三榜各自的空态由 RankGroup 表达。
           */}
          {variant !== "ranking" && !loading && !error && !needsLogin && !missingTopic && items.length === 0 && (
            <>
              {sort === "featured" ? (
                <div className="section-gap-tight">
                  <PageState
                    kind="empty"
                    title="精选还在挑选中"
                    description="编辑还没把内容放进精选池。先看最新，或按话题逛。"
                  />
                  <div className="text-center">
                    <Button variant="outline" onClick={() => changeSort("latest")}>
                      看看最新
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="section-gap-tight">
                  <PageState
                    kind="empty"
                    title={isFiltered ? "暂无符合筛选条件的内容" : "社区还在生长中"}
                    description={
                      isFiltered
                        ? "试试其他话题或内容类型。"
                        : "还没有内容可以浏览。成为第一个分享的人吧。"
                    }
                  />
                  {!isFiltered && (
                    <p className="text-center">
                      <Link
                        to="/studio"
                        className={cn(buttonVariants({ variant: "outline" }), "text-meta")}
                      >
                        去创作
                      </Link>
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          {variant === "ranking" && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                  <RankGroup
                    id="rank-articles"
                    title="文章榜"
                    label="文章榜"
                    emptyText="文章榜还没有内容"
                    emptyHint="读者读过、点赞过的文章会排在这里。"
                    items={rankBoards.ARTICLE.items}
                    loading={rankBoards.ARTICLE.loading}
                    error={rankBoards.ARTICLE.error}
                    onRetry={() => setRankRetry((r) => ({ ...r, ARTICLE: r.ARTICLE + 1 }))}
                    onToggleExpand={openReadingSheet}
                    featuredLead
                    initialVisible={10}
                  />
                </div>
                <div className="min-w-0 lg:col-span-4">
                  <RankGroup
                    id="rank-moments"
                    title="此刻榜"
                    label="此刻榜"
                    emptyText="此刻榜还没有内容"
                    emptyHint="社区里最近的分享会排在这里。"
                    items={rankBoards.MOMENT.items}
                    loading={rankBoards.MOMENT.loading}
                    error={rankBoards.MOMENT.error}
                    onRetry={() => setRankRetry((r) => ({ ...r, MOMENT: r.MOMENT + 1 }))}
                    onToggleExpand={openReadingSheet}
                    initialVisible={8}
                    multilineLines={3}
                  />
                </div>
              </div>
              <SeriesRankShowcase
                items={rankBoards.SERIES.items}
                loading={rankBoards.SERIES.loading}
                error={rankBoards.SERIES.error}
                onRetry={() => setRankRetry((r) => ({ ...r, SERIES: r.SERIES + 1 }))}
                onToggleExpand={openReadingSheet}
              />
            </div>
          )}
          {!loading && !error && items.length > 0 && variant === "feed" && (
            <section
              aria-labelledby="discover-feed-heading"
              className="rounded-card border border-border bg-card p-5 shadow-card"
            >
              <div className="mb-1 flex items-baseline justify-between border-b border-border/60 pb-3">
                <h2
                  id="discover-feed-heading"
                  className="font-display text-h3 font-semibold text-foreground"
                >
                  {topic
                    ? (topics.find((item) => item.slug === topic)?.name ?? "话题文章")
                    : sort === "featured"
                      ? "精选文章"
                      : sort === "interest"
                        ? "兴趣推荐"
                        : sort === "hot"
                          ? "最热文章"
                          : "最新文章"}
                </h2>
                {topic ? (
                  <button
                    type="button"
                    onClick={() => changeFilter("topic", "")}
                    className="focus-ring rounded-sm text-caption text-accent-strong hover:underline"
                  >
                    查看全部
                  </button>
                ) : null}
              </div>
              <ul className="flex flex-col">
                {items.map((item) => {
                  const key = itemKey(item);
                  return (
                    <li key={key} className="border-b border-border last:border-0">
                      <DiscoverListItem
                        item={item}
                        /* 文章页整页都是文章，类型徽章只是每行重复一遍的噪音；推荐页（混合流）保留。 */
                        showTypeBadge={type !== "ARTICLE"}
                        onToggleExpand={() => {
                          setSelectedItem(item);
                          setSheetOpen(true);
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {variant !== "ranking" && !loading && !error && loadMoreError && (
            <p role="alert" className="pt-2 text-right text-meta text-danger">
              {loadMoreError}
            </p>
          )}
          {variant !== "ranking" && !loading && !error && nextCursor && (
            <div
              ref={loadMoreSentinelRef}
              data-testid="load-more-sentinel"
              role="status"
              aria-live="polite"
              className="flex min-h-14 items-center justify-center text-meta text-foreground-soft"
            >
              {loadingMore ? "正在加载…" : null}
            </div>
          )}
          </div>
          {variant === "feed" && (topics.length > 0 || relatedCreators.length > 0) && !missingTopic && !error ? (
            <SectionRail
              label="按话题浏览"
              className="hidden lg:block lg:top-[calc(var(--shell-header-height)+2.6875rem+1.5rem)]"
            >
              <div className="flex flex-col gap-4">
                {topics.length > 0 ? (() => {
                  const TOPIC_RAIL_LIMIT = 12;
                  const sorted = [...topics].sort(
                    (a, b) => (b.contentCount ?? 0) - (a.contentCount ?? 0),
                  );
                  const topTopics = sorted.slice(0, TOPIC_RAIL_LIMIT);
                  const activeItem = topic
                    ? topics.find((item) => item.slug === topic)
                    : undefined;
                  const railTopics =
                    activeItem && !topTopics.some((item) => item.slug === activeItem.slug)
                      ? [...topTopics.slice(0, TOPIC_RAIL_LIMIT - 1), activeItem]
                      : topTopics;

                  return (
                    <div className="rounded-card border border-border bg-card p-4 shadow-card">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-card font-semibold text-primary">按话题浏览</h2>
                        {topics.length > TOPIC_RAIL_LIMIT ? (
                          <DiscoverTopicFilter
                            topics={topics}
                            activeTopic={topic}
                            onTopicChange={(value) => changeFilter("topic", value)}
                            topicsError={topicsError}
                          />
                        ) : (
                          <span className="text-caption tabular-nums text-foreground-soft">
                            {topics.length} 个
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => changeFilter("topic", "")}
                          className={cn(
                            "focus-ring rounded-full border px-3 py-1 text-caption transition-colors",
                            !topic
                              ? "border-accent-line bg-accent-soft font-medium text-accent-strong"
                              : "border-border text-foreground-soft hover:border-border-strong hover:text-foreground",
                          )}
                        >
                          全部话题
                        </button>
                        {railTopics.map((item) => {
                          const active = topic === item.slug;
                          return (
                            <button
                              key={item.slug}
                              type="button"
                              onClick={() => changeFilter("topic", active ? "" : item.slug)}
                              className={cn(
                                "focus-ring rounded-full border px-3 py-1 text-caption transition-colors",
                                active
                                  ? "border-accent-line bg-accent-soft font-medium text-accent-strong"
                                  : "border-border text-foreground-soft hover:border-border-strong hover:text-foreground",
                              )}
                            >
                              {item.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })() : null}
                {relatedCreators.length > 0 ? (
                  <section
                    aria-labelledby="discover-active-creators"
                    className="rounded-card border border-border bg-card p-4 shadow-card"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 id="discover-active-creators" className="text-card font-semibold text-primary">
                        {topic && topics.find((item) => item.slug === topic)?.name
                          ? `${topics.find((item) => item.slug === topic)?.name} · 活跃作者`
                          : "活跃创作者"}
                      </h2>
                      <Link
                        to="/creators"
                        className="shrink-0 rounded-md px-2 py-0.5 text-caption font-medium text-foreground-soft transition-colors hover:bg-surface-sunken hover:text-foreground"
                      >
                        全部 →
                      </Link>
                    </div>
                    <ul className="mt-2.5 flex list-none flex-col divide-y divide-border/60 p-0">
                      {relatedCreators.map((creator) => {
                        const displayName = creator.displayName?.trim() || creator.username;
                        return (
                          <li key={creator.username}>
                            <Link
                              to={`/u/${encodeURIComponent(creator.username)}`}
                              className="focus-ring group flex items-center justify-between gap-3 py-2.5"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-caption font-semibold text-foreground-soft ring-1 ring-border/70"
                                >
                                  {displayName.slice(0, 1).toUpperCase()}
                                </span>
                                <span className="truncate text-meta font-medium text-foreground transition-colors group-hover:text-accent-strong">
                                  {displayName}
                                </span>
                              </span>
                              <span className="shrink-0 text-caption tabular-nums text-foreground-soft">
                                {creator.contentCount} 篇
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : null}
              </div>
            </SectionRail>
          ) : null}
        </div>

      <DiscoverReadingSheet
        item={selectedItem}
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) setSelectedItem(null);
        }}
      />
    </DiscoverFrame>
  );
}
