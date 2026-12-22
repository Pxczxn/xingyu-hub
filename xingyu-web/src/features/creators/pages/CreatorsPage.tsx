import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen, Flame, Hash, Star, UserCheck, X } from "lucide-react";
import { creatorsApi } from "@/api/creators/creators.api";
import type {
  CreatorSort,
  CreatorSummary,
  CreatorTopicFacet,
} from "@/api/creators/creators.types";
import { clientSettingsApi } from "@/api/settings/client-settings.api";
import { socialApi } from "@/api/social/social.api";
import type { FollowUser } from "@/api/social/social.types";
import { usersApi } from "@/api/users/users.api";
import { SectionRail } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { SearchField } from "@/components/shared/SearchField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth.store";
import { DiscoverFrame } from "@/features/discover/components/DiscoverFrame";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/relative-time";
import {
  CreatorRow,
  creatorSummaryDisplayName,
  creatorSummaryInitial,
} from "../components/CreatorRow";
import {
  PINNED_TOPICS_KEY,
  parsePinnedTopics,
  readLocalPinnedTopics,
  writeLocalPinnedTopics,
} from "../pinned-topics";

const SEARCH_DEBOUNCE_MS = 250;
const PAGE_SIZE = 12;
const VISIBLE_TOPIC_LIMIT = 10;

const SORT_OPTIONS: ReadonlyArray<{ value: CreatorSort; label: string }> = [
  { value: "hot", label: "综合最热" },
  { value: "followers", label: "粉丝最多" },
  { value: "latest", label: "近期活跃" },
];

export function CreatorsPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [topics, setTopics] = useState<CreatorTopicFacet[]>([]);
  const [activeTopicSlug, setActiveTopicSlug] = useState("");
  const [sort, setSort] = useState<CreatorSort>("hot");
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");

  const [items, setItems] = useState<CreatorSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [allTotal, setAllTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [hotCreators, setHotCreators] = useState<CreatorSummary[]>([]);
  const [seriesCreators, setSeriesCreators] = useState<CreatorSummary[]>([]);
  const [myFollowing, setMyFollowing] = useState<FollowUser[]>([]);
  const [activityByUsername, setActivityByUsername] = useState<Record<string, string | null>>({});

  const [pinnedTopics, setPinnedTopics] = useState<string[]>(readLocalPinnedTopics);
  const [topicsModalOpen, setTopicsModalOpen] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [pendingUsername, setPendingUsername] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(keyword.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    if (!isAuthenticated) {
      setPinnedTopics(readLocalPinnedTopics());
      return;
    }
    let active = true;
    clientSettingsApi
      .get()
      .then((settings) => {
        if (!active) return;
        const remote = parsePinnedTopics(settings[PINNED_TOPICS_KEY]);
        if (remote === null) {
          const local = readLocalPinnedTopics();
          if (local.length > 0) {
            setPinnedTopics(local);
            void clientSettingsApi.update({ [PINNED_TOPICS_KEY]: local }).catch(() => undefined);
          }
          return;
        }
        setPinnedTopics(remote);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const togglePinTopic = useCallback(
    (topicName: string) => {
      const next = pinnedTopics.includes(topicName)
        ? pinnedTopics.filter((name) => name !== topicName)
        : [...pinnedTopics, topicName];
      const alive = next.filter((name) => topics.some((t) => t.name === name));
      setPinnedTopics(alive);
      writeLocalPinnedTopics(alive);
      if (isAuthenticated) {
        void clientSettingsApi.update({ [PINNED_TOPICS_KEY]: alive }).catch(() => undefined);
      }
    },
    [isAuthenticated, pinnedTopics, topics],
  );

  useEffect(() => {
    let active = true;
    creatorsApi
      .listTopics()
      .then((list) => {
        if (active) setTopics(list ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const initialLoad = items.length === 0;
    if (initialLoad) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setFailed(false);

    creatorsApi
      .list({
        topic: activeTopicSlug || undefined,
        q: query || undefined,
        sort,
        limit: PAGE_SIZE,
      })
      .then((page) => {
        if (!active) return;
        const resolvedTotal = page.total ?? page.items?.length ?? 0;
        setItems(page.items ?? []);
        setTotal(resolvedTotal);
        if (!activeTopicSlug && !query) {
          setAllTotal(resolvedTotal);
        }
        setNextCursor(page.nextCursor ?? null);
        setLoading(false);
        setIsRefreshing(false);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setLoading(false);
        setIsRefreshing(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTopicSlug, query, sort, reloadKey]);

  useEffect(() => {
    let active = true;
    const topicParam = activeTopicSlug || undefined;
    creatorsApi
      .list({ topic: topicParam, sort: "hot", limit: 50 })
      .then((page) => {
        if (!active) return;
        const list = page.items ?? [];
        setHotCreators(list.slice(0, 5));
        setSeriesCreators(
          list
            .filter((c) => c.seriesCount > 0)
            .sort((a, b) => b.seriesCount - a.seriesCount || b.followerCount - a.followerCount)
            .slice(0, 5),
        );
        setActivityByUsername((prev) => {
          const next = { ...prev };
          for (const c of list) {
            if (c.lastActiveAt) next[c.username] = c.lastActiveAt;
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeTopicSlug]);

  useEffect(() => {
    if (!isAuthenticated) {
      setMyFollowing([]);
      return;
    }
    let active = true;
    socialApi
      .listMyFollowing(5)
      .then((list) => {
        if (active) setMyFollowing(list ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    creatorsApi
      .list({
        topic: activeTopicSlug || undefined,
        q: query || undefined,
        sort,
        limit: PAGE_SIZE,
        cursor: nextCursor,
      })
      .then((page) => {
        setItems((prev) => [...prev, ...(page.items ?? [])]);
        setNextCursor(page.nextCursor ?? null);
        if (page.total != null) setTotal(page.total);
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  }, [activeTopicSlug, loadingMore, nextCursor, query, sort]);

  const toggleFollow = useCallback(
    async (creator: CreatorSummary) => {
      if (!isAuthenticated) {
        navigate("/login?returnTo=/creators");
        return;
      }
      const wasFollowing = creator.following === true;
      setFollowError(null);
      setPendingUsername(creator.username);
      try {
        if (wasFollowing) {
          await usersApi.unfollowUser(creator.username);
        } else {
          await usersApi.followUser(creator.username);
        }
        const applyFollow = (row: CreatorSummary) =>
          row.username === creator.username
            ? {
                ...row,
                following: !wasFollowing,
                followerCount: Math.max(0, row.followerCount + (wasFollowing ? -1 : 1)),
              }
            : row;
        setItems((rows) => rows.map(applyFollow));
        setHotCreators((rows) => rows.map(applyFollow));
        if (creator.lastActiveAt) {
          setActivityByUsername((prev) => ({
            ...prev,
            [creator.username]: creator.lastActiveAt ?? null,
          }));
        }
        setMyFollowing((prev) => {
          if (wasFollowing) {
            return prev.filter((item) => item.username !== creator.username);
          }
          const added: FollowUser = {
            userId: "",
            username: creator.username,
            displayName: creator.displayName ?? null,
            followedAt: new Date().toISOString(),
          };
          return [added, ...prev.filter((item) => item.username !== creator.username)].slice(0, 5);
        });
        if (wasFollowing) {
          void socialApi
            .listMyFollowing(5)
            .then((list) => setMyFollowing(list ?? []))
            .catch(() => undefined);
        }
      } catch {
        setFollowError("关注操作未完成，请确认登录状态后重试。");
      } finally {
        setPendingUsername(null);
      }
    },
    [isAuthenticated, navigate],
  );

  const visibleTopics = useMemo(() => {
    const pinnedSet = new Set(pinnedTopics);
    const pinnedList = topics.filter((t) => pinnedSet.has(t.name));
    const unpinnedList = topics.filter((t) => !pinnedSet.has(t.name) && t.creatorCount > 0);
    const combined = [...pinnedList, ...unpinnedList].slice(0, VISIBLE_TOPIC_LIMIT);
    if (activeTopicSlug && !combined.some((t) => t.slug === activeTopicSlug)) {
      const selected = topics.find((t) => t.slug === activeTopicSlug);
      if (selected) combined.push(selected);
    }
    return combined;
  }, [activeTopicSlug, pinnedTopics, topics]);

  const activeTopicName = useMemo(() => {
    if (!activeTopicSlug) return "全部创作者";
    return topics.find((t) => t.slug === activeTopicSlug)?.name ?? "全部创作者";
  }, [activeTopicSlug, topics]);

  const handleSelectTopicByName = useCallback(
    (topicName: string) => {
      const match = topics.find((t) => t.name === topicName);
      if (match) {
        setActiveTopicSlug((prev) => (prev === match.slug ? "" : match.slug));
      }
    },
    [topics],
  );

  const hasMoreTopics = topics.length > visibleTopics.length;

  return (
    <DiscoverFrame
      title="探索创作者"
      description="认识持续输出好内容的社区创作者。"
      contentClassName="mt-5"
      actions={
        <SearchField
          value={keyword}
          onChange={setKeyword}
          ariaLabel="搜索创作者"
          placeholder="搜索创作者昵称、简介或话题"
          className="w-full sm:w-72"
        />
      }
    >
      {/* Mobile / tablet horizontal topic chips */}
      <div
        role="tablist"
        aria-label="创作者话题筛选"
        className="mb-4 flex flex-wrap items-center gap-2 xl:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTopicSlug === ""}
          onClick={() => setActiveTopicSlug("")}
          className={cn(
            "focus-ring shrink-0 rounded-chip px-3 py-1.5 text-caption font-medium transition-colors",
            activeTopicSlug === ""
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-foreground-soft hover:border-foreground/25 hover:text-foreground",
          )}
        >
          全部创作者
        </button>
        {visibleTopics.map((topic) => {
          const selected = activeTopicSlug === topic.slug;
          return (
            <button
              key={topic.slug}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTopicSlug(selected ? "" : topic.slug)}
              className={cn(
                "focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-chip px-3 py-1.5 text-caption font-medium transition-colors",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground-soft hover:border-foreground/25 hover:text-foreground",
              )}
            >
              <span>{topic.name}</span>
              <span
                className={cn(
                  "text-caption tabular-nums",
                  selected ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {topic.creatorCount}
              </span>
            </button>
          );
        })}
        {hasMoreTopics ? (
          <button
            type="button"
            onClick={() => setTopicsModalOpen(true)}
            className="focus-ring shrink-0 rounded-chip border border-border bg-card px-3 py-1.5 text-caption font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-primary"
          >
            更多话题 ({topics.length})
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[188px_minmax(0,1fr)_280px]">
        {/* Left Sticky Topic Navigation */}
        <aside
          aria-label="创作者话题导航"
          className="hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:sticky xl:top-[calc(var(--shell-header-height)+var(--discover-tabs-height,2.6875rem)+1.25rem)] xl:block xl:max-h-[calc(100vh-var(--shell-header-height)-var(--discover-tabs-height,2.6875rem)-2.5rem)] xl:overflow-y-auto"
        >
          <nav className="flex flex-col rounded-card border border-border/70 bg-card p-2 xl:min-h-[529px]">
            <p className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-1 text-caption font-medium tracking-[0.06em] text-muted-foreground">
              <Hash className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
              话题
            </p>
            <ul className="space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopicSlug("")}
                  className={cn(
                    "focus-ring flex w-full items-center justify-between rounded-md px-2.5 py-[7px] text-left text-meta transition-colors",
                    activeTopicSlug === ""
                      ? "bg-primary font-medium text-primary-foreground"
                      : "text-foreground-soft hover:bg-surface-sunken hover:text-foreground",
                  )}
                >
                  <span>全部创作者</span>
                  {allTotal > 0 ? (
                    <span
                      className={cn(
                        "ml-2 shrink-0 text-caption tabular-nums",
                        activeTopicSlug === ""
                          ? "text-primary-foreground/80"
                          : "text-muted-foreground",
                      )}
                    >
                      {allTotal}
                    </span>
                  ) : null}
                </button>
              </li>
              {visibleTopics.map((topic) => {
                const selected = activeTopicSlug === topic.slug;
                const isPinned = pinnedTopics.includes(topic.name);
                return (
                  <li key={topic.slug} className="group flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setActiveTopicSlug(selected ? "" : topic.slug)}
                      className={cn(
                        "focus-ring flex min-w-0 flex-1 items-center justify-between rounded-md px-2.5 py-[7px] text-left text-meta transition-colors",
                        selected
                          ? "bg-primary font-medium text-primary-foreground"
                          : "text-foreground-soft hover:bg-surface-sunken hover:text-foreground",
                      )}
                    >
                      <span className="min-w-0 truncate">{topic.name}</span>
                      <span className="ml-2 flex shrink-0 items-center gap-1.5">
                        {isPinned ? (
                          <Star
                            className={cn(
                              "h-3 w-3 shrink-0 fill-current",
                              selected ? "text-primary-foreground/90" : "text-accent-strong",
                            )}
                            aria-hidden
                          />
                        ) : null}
                        <span
                          className={cn(
                            "text-caption tabular-nums",
                            selected ? "text-primary-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {topic.creatorCount}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {hasMoreTopics ? (
              <div className="mt-auto border-t border-border/60 pt-2">
                <button
                  type="button"
                  onClick={() => setTopicsModalOpen(true)}
                  className="focus-ring flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-caption font-medium text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-primary"
                >
                  <span>更多话题</span>
                  <span className="tabular-nums">{topics.length}</span>
                </button>
              </div>
            ) : null}
          </nav>
        </aside>

        {/* Middle Main Content */}
        <div className="min-w-0 min-h-[560px] rounded-card border border-border/70 bg-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-h3 font-semibold text-primary">{activeTopicName}</h2>
              {!loading && !failed ? (
                <span className="rounded-chip bg-surface-sunken px-2 py-0.5 text-caption tabular-nums text-muted-foreground">
                  共 {total} 位
                </span>
              ) : null}
            </div>

            <div
              role="group"
              aria-label="创作者排序"
              className="inline-flex items-center rounded-chip border border-border/80 bg-card p-0.5"
            >
              {SORT_OPTIONS.map((option) => {
                const active = sort === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSort(option.value)}
                    className={cn(
                      "focus-ring rounded-chip px-3 py-1 text-caption font-medium transition-colors",
                      active
                        ? "bg-surface-sunken text-primary"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {followError ? (
            <p
              role="alert"
              className="rounded-control border border-destructive/40 bg-card p-3 text-meta text-destructive"
            >
              {followError}
            </p>
          ) : null}

          {loading ? <PageState kind="loading" /> : null}

          {!loading && failed ? (
            <div className="space-y-3">
              <PageState kind="error" title="创作者列表加载失败" description="请稍后重试。" />
              <div className="text-center">
                <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
                  重新加载
                </Button>
              </div>
            </div>
          ) : null}

          {!loading && !failed && items.length === 0 ? (
            <div className="space-y-3">
              <PageState
                kind="empty"
                title={query || activeTopicSlug ? "没有匹配的创作者" : "暂无创作者"}
                description={
                  query || activeTopicSlug
                    ? "换个关键词或切换话题试试。"
                    : "社区创作者正在陆续加入。"
                }
              />
              {query || activeTopicSlug ? (
                <div className="text-center">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setKeyword("");
                      setQuery("");
                      setActiveTopicSlug("");
                    }}
                  >
                    重置筛选
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {!loading && !failed && items.length > 0 ? (
            <div
              className={cn(
                "space-y-5 transition-opacity duration-150",
                isRefreshing && "opacity-60",
              )}
            >
              <ul
                aria-label="创作者列表"
                className="grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"
              >
                {items.map((creator) => (
                  <li key={creator.username} className="min-w-0">
                    <CreatorRow
                      creator={creator}
                      onToggleFollow={(target) => void toggleFollow(target)}
                      onSelectTopic={handleSelectTopicByName}
                      followPending={pendingUsername === creator.username}
                    />
                  </li>
                ))}
              </ul>

              {nextCursor ? (
                <div className="flex justify-center pt-1">
                  <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore ? "加载中..." : "加载更多创作者"}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Right Sticky Rail: Unified Single Card with Two 5-Slot Leaderboards */}
        <SectionRail
          label="作者榜单"
          className="xl:top-[calc(var(--shell-header-height)+var(--discover-tabs-height,2.6875rem)+1.25rem)] xl:max-h-[calc(100vh-var(--shell-header-height)-var(--discover-tabs-height,2.6875rem)-2.5rem)]"
        >
          <section className="overflow-hidden rounded-card border border-border/70 bg-card">
            <div className="p-4">
              <h2 className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                人气作者榜
              </h2>
              <ol className="mt-2.5 divide-y divide-border/50">
                {Array.from({ length: 5 }, (_, index) => {
                  const creator = hotCreators[index];
                  if (!creator) {
                    return (
                      <li key={`hot-empty-${index}`} className="flex items-center gap-2.5 py-2">
                        <span className="w-4 shrink-0 text-caption font-semibold tabular-nums text-muted-foreground/40">
                          {index + 1}
                        </span>
                        <span className="text-caption text-muted-foreground/50">虚位以待</span>
                      </li>
                    );
                  }
                  const metric =
                    creator.followerCount > 0
                      ? `${creator.followerCount} 粉丝`
                      : `${creator.articleCount + creator.seriesCount} 作品`;
                  return (
                    <li key={creator.username} className="flex items-center gap-2.5 py-2">
                      <span
                        className={cn(
                          "w-4 shrink-0 text-caption font-semibold tabular-nums",
                          index < 3 ? "text-accent-strong" : "text-muted-foreground/70",
                        )}
                      >
                        {index + 1}
                      </span>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-caption font-medium text-muted-foreground">
                        {creator.avatar ? (
                          <img src={creator.avatar} alt="" className="h-full w-full object-cover" />
                        ) : (
                          creatorSummaryInitial(creator)
                        )}
                      </span>
                      <Link
                        to={`/u/${encodeURIComponent(creator.username)}`}
                        className="focus-ring min-w-0 flex-1 truncate text-meta text-foreground-soft transition-colors hover:text-accent-strong"
                      >
                        {creatorSummaryDisplayName(creator)}
                      </Link>
                      <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                        {metric}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="border-t border-border-strong/35 p-4">
              {isAuthenticated && myFollowing.length > 0 ? (
                <>
                  <h2 className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground">
                    <UserCheck className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                    我的关注
                  </h2>
                  <ul className="mt-2.5 divide-y divide-border/50">
                    {Array.from({ length: 5 }, (_, index) => {
                      const item = myFollowing[index];
                      if (!item) {
                        return (
                          <li key={`follow-empty-${index}`} className="flex items-center gap-2.5 py-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-caption text-muted-foreground/40">
                              ·
                            </span>
                            <span className="text-caption text-muted-foreground/50">待关注</span>
                          </li>
                        );
                      }
                      const displayName = item.displayName?.trim() || item.username;
                      const initial = displayName.slice(0, 1).toUpperCase();
                      const updatedAt = activityByUsername[item.username];
                      const timeLabel = formatRelativeTime(updatedAt) ?? "暂无更新";
                      return (
                        <li key={item.username} className="flex items-center gap-2.5 py-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-caption font-medium text-muted-foreground">
                            {initial}
                          </span>
                          <Link
                            to={`/u/${encodeURIComponent(item.username)}`}
                            className="focus-ring min-w-0 flex-1 truncate text-meta text-foreground-soft transition-colors hover:text-accent-strong"
                          >
                            {displayName}
                          </Link>
                          <span
                            title={updatedAt ? "最近更新时间" : undefined}
                            className="shrink-0 text-caption tabular-nums text-muted-foreground"
                          >
                            {timeLabel}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <>
                  <h2 className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground">
                    <BookOpen className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                    专栏作者
                  </h2>
                  <ol className="mt-2.5 divide-y divide-border/50">
                    {Array.from({ length: 5 }, (_, index) => {
                      const creator = seriesCreators[index];
                      if (!creator) {
                        return (
                          <li key={`series-empty-${index}`} className="flex items-center gap-2.5 py-2">
                            <span className="w-4 shrink-0 text-caption font-semibold tabular-nums text-muted-foreground/40">
                              {index + 1}
                            </span>
                            <span className="text-caption text-muted-foreground/50">虚位以待</span>
                          </li>
                        );
                      }
                      return (
                        <li key={creator.username} className="flex items-center gap-2.5 py-2">
                          <span className="w-4 shrink-0 text-caption font-semibold tabular-nums text-muted-foreground/60">
                            {index + 1}
                          </span>
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-caption font-medium text-muted-foreground">
                            {creator.avatar ? (
                              <img src={creator.avatar} alt="" className="h-full w-full object-cover" />
                            ) : (
                              creatorSummaryInitial(creator)
                            )}
                          </span>
                          <Link
                            to={`/u/${encodeURIComponent(creator.username)}`}
                            className="focus-ring min-w-0 flex-1 truncate text-meta text-foreground-soft transition-colors hover:text-accent-strong"
                          >
                            {creatorSummaryDisplayName(creator)}
                          </Link>
                          <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                            {creator.seriesCount} 星册
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </div>
          </section>
        </SectionRail>
      </div>

      {topicsModalOpen ? (
        <AllTopicsModal
          topics={topics}
          activeTopicSlug={activeTopicSlug}
          pinnedTopics={pinnedTopics}
          onSelectTopic={(slug) => {
            setActiveTopicSlug(slug);
            setTopicsModalOpen(false);
          }}
          onTogglePin={togglePinTopic}
          onClose={() => setTopicsModalOpen(false)}
        />
      ) : null}
    </DiscoverFrame>
  );
}

function AllTopicsModal({
  topics,
  activeTopicSlug,
  pinnedTopics,
  onSelectTopic,
  onTogglePin,
  onClose,
}: {
  topics: CreatorTopicFacet[];
  activeTopicSlug: string;
  pinnedTopics: string[];
  onSelectTopic: (slug: string) => void;
  onTogglePin: (name: string) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) => t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q),
    );
  }, [filter, topics]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-topics-modal-title"
      className="fixed inset-0 z-modal flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-card border border-border bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
          <div>
            <h2 id="all-topics-modal-title" className="text-h3 font-semibold text-primary">
              全部话题
            </h2>
            <p className="mt-0.5 text-caption text-muted-foreground">
              点击星标可将常用话题置顶到左侧栏
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="focus-ring grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-sunken hover:text-primary"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="border-b border-border/60 px-5 py-3">
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="搜索话题名称..."
            className="h-9 bg-surface-sunken text-meta shadow-none focus-visible:bg-card"
            autoFocus
          />
        </div>

        <ul className="flex-1 divide-y divide-border/50 overflow-y-auto px-3 py-2">
          {filtered.map((topic) => {
            const selected = activeTopicSlug === topic.slug;
            const isPinned = pinnedTopics.includes(topic.name);
            return (
              <li key={topic.slug} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-sunken">
                <button
                  type="button"
                  onClick={() => onSelectTopic(selected ? "" : topic.slug)}
                  className={cn(
                    "focus-ring flex min-w-0 flex-1 items-center justify-between rounded-md py-1 text-left text-meta",
                    selected ? "font-semibold text-accent-strong" : "text-foreground-soft",
                  )}
                >
                  <span className="truncate">{topic.name}</span>
                  <span className="ml-2 shrink-0 text-caption tabular-nums text-muted-foreground">
                    {topic.creatorCount} 位作者
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePin(topic.name)}
                  aria-pressed={isPinned}
                  aria-label={`${isPinned ? "取消置顶" : "置顶"} ${topic.name}`}
                  className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-primary"
                >
                  <Star
                    className={cn("h-3.5 w-3.5", isPinned && "fill-current text-accent-strong")}
                    aria-hidden
                  />
                </button>
              </li>
            );
          })}
          {filtered.length === 0 ? (
            <li className="py-8 text-center text-meta text-muted-foreground">没有找到匹配的话题</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
