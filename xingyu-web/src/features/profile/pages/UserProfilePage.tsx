import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Globe, Sparkles } from "lucide-react";
import { usersApi } from "@/api/users/users.api";
import type { ProfileDetail, SpaceWorks } from "@/api/users/users.types";
import { momentsApi } from "@/api/moments/moments.api";
import type { MomentView } from "@/api/moments/moments.types";
import { seriesApi } from "@/api/series/series.api";
import type { PublicSeriesSummary } from "@/api/series/series.types";
import { ApiError } from "@/api/client";
import { useAuth } from "@/features/auth/auth.store";
import { ProfileWorks } from "@/features/profile/components/ProfileWorks";
import { ProfileWorksFilter } from "@/features/profile/components/ProfileWorksFilter";
import { ProfileMoments } from "@/features/profile/components/ProfileMoments";
import { ProfileSeries } from "@/features/profile/components/ProfileSeries";
import { usePagedSection } from "@/features/profile/usePagedSection";
import { ProfileBlockControl } from "@/features/blocks/components/ProfileBlockControl";
import { isBlockedUsername, loadBlockedUsers } from "@/features/blocks/blocked-users.store";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type LoadState =
  | { kind: "loading" }
  | { kind: "notfound" }
  | { kind: "error" }
  | { kind: "ready"; profile: ProfileDetail };

type BlockStatus = "unknown" | "loading" | "blocked" | "clear";
type ProfileTab = "articles" | "series" | "moments";

export function UserProfilePage() {
  const { username = "" } = useParams<{ username: string }>();
  const { isAuthenticated } = useAuth();

  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [works, setWorks] = useState<SpaceWorks | null>(null);
  const [worksError, setWorksError] = useState(false);
  const [worksPending, setWorksPending] = useState(false);

  const loadSeries = useCallback(
    (name: string, cursor: string | null) =>
      cursor ? seriesApi.listByUsername(name, { cursor }) : seriesApi.listByUsername(name),
    [],
  );
  const loadMoments = useCallback(
    (name: string, cursor: string | null) =>
      cursor ? momentsApi.listByUsername(name, { cursor }) : momentsApi.listByUsername(name),
    [],
  );
  const seriesSection = usePagedSection<PublicSeriesSummary>(username, loadSeries);
  const momentsSection = usePagedSection<MomentView>(username, loadMoments);

  const [filter, setFilter] = useState<{ username: string; slug: string | null }>({
    username,
    slug: null,
  });
  const categorySlug = filter.username === username ? filter.slug : null;

  const [tabState, setTabState] = useState<{ username: string; tab: ProfileTab | null }>({
    username,
    tab: null,
  });

  const [following, setFollowing] = useState(false);
  const [followPending, setFollowPending] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [blockStatus, setBlockStatus] = useState<BlockStatus>("unknown");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!username) {
      setState({ kind: "notfound" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    setFollowError(null);
    setWorks(null);
    setWorksError(false);

    usersApi
      .getProfile(username)
      .then((profile) => {
        if (!active) return;
        setState({ kind: "ready", profile });
        setFollowing(profile.following === true);
      })
      .catch((err) => {
        if (!active) return;
        const status = err instanceof ApiError ? err.problem.status : 0;
        setState({ kind: status === 404 ? "notfound" : "error" });
      });

    return () => {
      active = false;
    };
  }, [username, reloadKey]);

  useEffect(() => {
    if (!username) return;
    let active = true;
    setWorksError(false);
    setWorksPending(true);

    usersApi
      .getUserWorks(username, categorySlug ?? undefined)
      .then((data) => {
        if (!active) return;
        setWorks(data);
        setWorksPending(false);
      })
      .catch(() => {
        if (!active) return;
        setWorksError(true);
        setWorksPending(false);
      });

    return () => {
      active = false;
    };
  }, [username, categorySlug, reloadKey]);

  const owner = state.kind === "ready" ? state.profile.owner === true : null;
  const canBlock = isAuthenticated && owner === false;

  useEffect(() => {
    if (!canBlock || !username) {
      setBlockStatus("unknown");
      return;
    }
    let active = true;
    setBlockStatus("loading");
    loadBlockedUsers()
      .then(() => {
        if (active) setBlockStatus(isBlockedUsername(username) ? "blocked" : "clear");
      })
      .catch(() => {
        if (active) setBlockStatus("unknown");
      });
    return () => {
      active = false;
    };
  }, [canBlock, username]);

  async function toggleFollow() {
    if (followPending) return;
    setFollowError(null);
    const next = !following;
    setFollowing(next);
    setFollowPending(true);
    try {
      if (next) await usersApi.followUser(username);
      else await usersApi.unfollowUser(username);
    } catch {
      setFollowing(!next);
      setFollowError("操作失败，请稍后重试");
    } finally {
      setFollowPending(false);
    }
  }

  const handleRelationshipChanged = useCallback(
    async (nextBlocked: boolean) => {
      setBlockStatus(nextBlocked ? "blocked" : "clear");
      if (nextBlocked) setFollowing(false);
      try {
        const profile = await usersApi.getProfile(username);
        setState({ kind: "ready", profile });
        setFollowing(profile.following === true);
      } catch {
        // Keep 204-confirmed state
      }
    },
    [username],
  );

  function handleSelectCategory(slug: string | null) {
    if (slug === categorySlug) return;
    setFilter({ username, slug });
  }

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "notfound") {
    return <PageState kind="empty" title="星友不存在" description="该星友可能已注销或改名。" />;
  }
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }

  const { profile } = state;
  const displayName = profile.displayName?.trim() || profile.username;
  const initial = displayName.slice(0, 1).toUpperCase();

  const defaultTab: ProfileTab =
    (profile.articleCount ?? 0) > 0
      ? "articles"
      : (profile.seriesCount ?? 0) > 0
        ? "series"
        : (profile.momentCount ?? 0) > 0
          ? "moments"
          : "articles";

  const activeTab: ProfileTab =
    tabState.username === username && tabState.tab ? tabState.tab : defaultTab;

  const tabs: ReadonlyArray<{ id: ProfileTab; label: string; count: number }> = [
    { id: "articles", label: "文章", count: profile.articleCount ?? 0 },
    { id: "series", label: "星册", count: profile.seriesCount ?? 0 },
    { id: "moments", label: "此刻", count: profile.momentCount ?? 0 },
  ];

  return (
    <div className="pb-10">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
        {/* 左主列：身份卡 + Tab 内容卡 */}
        <div className="min-w-0 space-y-5">
          {/* 身份信息卡 */}
          <section
            aria-label="个人资料"
            className="rounded-card border border-border/80 bg-card p-6 sm:p-7"
          >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                <span
                  aria-hidden="true"
                  className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/10 text-h2 font-semibold text-primary ring-1 ring-accent/15 sm:h-[72px] sm:w-[72px]"
                >
                  {profile.avatar ? (
                    <img src={profile.avatar} alt="" className="h-full w-full object-cover" />
                  ) : (
                    initial
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-h1 leading-tight text-primary">{displayName}</h1>
                  <p className="mt-0.5 truncate text-meta text-muted-foreground">
                    @{profile.username}
                  </p>
                  {profile.bio ? (
                    <p className="mt-2.5 text-meta leading-relaxed text-foreground-soft">
                      {profile.bio}
                    </p>
                  ) : null}
                  {profile.websiteUrl ? (
                    <a
                      href={profile.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="focus-ring mt-2 inline-flex max-w-full items-center gap-1.5 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{profile.websiteUrl}</span>
                    </a>
                  ) : null}
                </div>
              </div>

              {/* 操作区 */}
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {profile.owner ? (
                  <Button asChild variant="outline" size="sm">
                    <Link to="/settings/profile">编辑资料</Link>
                  </Button>
                ) : !isAuthenticated ? (
                  <Button asChild size="sm">
                    <Link to={`/login?returnTo=${encodeURIComponent(`/u/${profile.username}`)}`}>
                      登录后关注
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant={following ? "outline" : "default"}
                      disabled={followPending}
                      onClick={() => void toggleFollow()}
                    >
                      {following ? "已关注" : "关注"}
                    </Button>
                    {canBlock && (blockStatus === "blocked" || blockStatus === "clear") ? (
                      <ProfileBlockControl
                        username={username}
                        blocked={blockStatus === "blocked"}
                        onRelationshipChanged={handleRelationshipChanged}
                      />
                    ) : null}
                  </>
                )}
              </div>
            </div>

            {followError ? (
              <p role="alert" className="mt-3 text-caption text-destructive">
                {followError}
              </p>
            ) : null}

            {/* 移动端紧凑数据条（与右轨「创作概览」共用 profile-stats 钩子） */}
            <div
              data-testid="profile-stats"
              className="mt-5 grid grid-cols-4 divide-x divide-border/60 rounded-md bg-surface-sunken/60 py-2.5 text-center lg:hidden"
            >
              {profile.owner ? (
                <Link to="/me/followers" className="focus-ring block rounded-sm transition-colors hover:bg-surface-sunken">
                  <div className="text-meta font-semibold tabular-nums text-primary">
                    {profile.followerCount ?? 0}
                  </div>
                  <div className="text-[11px] text-muted-foreground">粉丝</div>
                </Link>
              ) : (
                <div>
                  <div className="text-meta font-semibold tabular-nums text-primary">
                    {profile.followerCount ?? 0}
                  </div>
                  <div className="text-[11px] text-muted-foreground">粉丝</div>
                </div>
              )}
              {profile.owner ? (
                <Link to="/me/following" className="focus-ring block rounded-sm transition-colors hover:bg-surface-sunken">
                  <div className="text-meta font-semibold tabular-nums text-primary">
                    {profile.followingCount ?? 0}
                  </div>
                  <div className="text-[11px] text-muted-foreground">关注</div>
                </Link>
              ) : (
                <div>
                  <div className="text-meta font-semibold tabular-nums text-primary">
                    {profile.followingCount ?? 0}
                  </div>
                  <div className="text-[11px] text-muted-foreground">关注</div>
                </div>
              )}
              <div>
                <div className="text-meta font-semibold tabular-nums text-primary">
                  {profile.articleCount ?? 0}
                </div>
                <div className="text-[11px] text-muted-foreground">文章</div>
              </div>
              <div>
                <div className="text-meta font-semibold tabular-nums text-primary">
                  {profile.seriesCount ?? 0}
                </div>
                <div className="text-[11px] text-muted-foreground">星册</div>
              </div>
            </div>
          </section>

          {/* Tab 内容卡 */}
          <section
            aria-label="公开作品"
            className="overflow-hidden rounded-card border border-border/80 bg-card"
          >
            <div
              role="tablist"
              aria-label="内容分类"
              className="flex items-center gap-6 border-b border-border/70 px-5 sm:px-6"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTabState({ username, tab: tab.id })}
                    className={cn(
                      "focus-ring relative -mb-px inline-flex items-center gap-1.5 border-b-2 py-3.5 text-meta transition-colors",
                      selected
                        ? "border-primary font-semibold text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-chip px-1.5 py-0.5 text-[11px] tabular-nums",
                        selected
                          ? "bg-surface-sunken text-primary"
                          : "text-muted-foreground/80",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div role="tabpanel" className="min-h-[360px] p-5 sm:p-6">
              {activeTab === "articles" ? (
                <div className="min-w-0">
                  <ProfileWorksFilter
                    categories={works?.categories ?? []}
                    active={categorySlug}
                    onSelect={handleSelectCategory}
                  />

                  {worksError ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p role="alert" data-testid="works-error" className="text-sm text-destructive">
                        文章加载失败
                      </p>
                      <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                        重新加载文章
                      </Button>
                    </div>
                  ) : works ? (
                    <ProfileWorks works={works} filterSlug={categorySlug} pending={worksPending} />
                  ) : (
                    <PageState kind="loading" />
                  )}
                </div>
              ) : null}

              {activeTab === "series" ? (
                seriesSection.error ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      role="alert"
                      data-testid="profile-series-error"
                      className="text-sm text-destructive"
                    >
                      星册加载失败
                    </p>
                    <Button variant="outline" onClick={seriesSection.retry}>
                      重新加载星册
                    </Button>
                  </div>
                ) : seriesSection.items ? (
                  <ProfileSeries
                    series={seriesSection.items}
                    onLoadMore={seriesSection.cursor ? seriesSection.loadMore : undefined}
                    loadingMore={seriesSection.loadingMore}
                    loadMoreError={seriesSection.loadMoreError}
                  />
                ) : (
                  <PageState kind="loading" />
                )
              ) : null}

              {activeTab === "moments" ? (
                momentsSection.error ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      role="alert"
                      data-testid="profile-moments-error"
                      className="text-sm text-destructive"
                    >
                      此刻加载失败
                    </p>
                    <Button variant="outline" onClick={momentsSection.retry}>
                      重新加载此刻
                    </Button>
                  </div>
                ) : momentsSection.items ? (
                  <ProfileMoments
                    moments={momentsSection.items}
                    onLoadMore={momentsSection.cursor ? momentsSection.loadMore : undefined}
                    loadingMore={momentsSection.loadingMore}
                    loadMoreError={momentsSection.loadMoreError}
                  />
                ) : (
                  <PageState kind="loading" />
                )
              ) : null}
            </div>
          </section>
        </div>

        {/* 右侧 300px 吸顶栏 */}
        <aside
          aria-label="创作概览"
          className="hidden space-y-4 lg:sticky lg:top-[calc(var(--shell-header-height)+2rem)] lg:block lg:self-start"
        >
          <section className="rounded-card border border-border/70 bg-card p-5">
            <h2 className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
              <span>创作概览</span>
            </h2>

            <div data-testid="profile-stats" className="mt-3.5 grid grid-cols-2 gap-2.5">
              {profile.owner ? (
                <Link
                  to="/me/followers"
                  className="focus-ring rounded-md bg-surface-sunken/60 px-3 py-2.5 transition-colors hover:bg-surface-sunken"
                >
                  <div className="text-h3 font-semibold tabular-nums text-primary">
                    {profile.followerCount ?? 0}
                  </div>
                  <div className="mt-0.5 text-caption text-muted-foreground">粉丝</div>
                </Link>
              ) : (
                <div className="rounded-md bg-surface-sunken/60 px-3 py-2.5">
                  <div className="text-h3 font-semibold tabular-nums text-primary">
                    {profile.followerCount ?? 0}
                  </div>
                  <div className="mt-0.5 text-caption text-muted-foreground">粉丝</div>
                </div>
              )}
              {profile.owner ? (
                <Link
                  to="/me/following"
                  className="focus-ring rounded-md bg-surface-sunken/60 px-3 py-2.5 transition-colors hover:bg-surface-sunken"
                >
                  <div className="text-h3 font-semibold tabular-nums text-primary">
                    {profile.followingCount ?? 0}
                  </div>
                  <div className="mt-0.5 text-caption text-muted-foreground">关注</div>
                </Link>
              ) : (
                <div className="rounded-md bg-surface-sunken/60 px-3 py-2.5">
                  <div className="text-h3 font-semibold tabular-nums text-primary">
                    {profile.followingCount ?? 0}
                  </div>
                  <div className="mt-0.5 text-caption text-muted-foreground">关注</div>
                </div>
              )}
              <div className="rounded-md bg-surface-sunken/60 px-3 py-2.5">
                <div className="text-h3 font-semibold tabular-nums text-primary">
                  {profile.articleCount ?? 0}
                </div>
                <div className="mt-0.5 text-caption text-muted-foreground">公开文章</div>
              </div>
              <div className="rounded-md bg-surface-sunken/60 px-3 py-2.5">
                <div className="text-h3 font-semibold tabular-nums text-primary">
                  {profile.seriesCount ?? 0}
                </div>
                <div className="mt-0.5 text-caption text-muted-foreground">公开星册</div>
              </div>
            </div>

            {(profile.momentCount ?? 0) > 0 ? (
              <p className="mt-3 border-t border-border/60 pt-3 text-caption tabular-nums text-muted-foreground">
                公开此刻 · {profile.momentCount} 条
              </p>
            ) : null}

            {profile.owner ? (
              <Button asChild variant="outline" size="sm" className="mt-4 w-full">
                <Link to="/studio">进入星坊</Link>
              </Button>
            ) : null}
          </section>

          {/*
            2026-12-11 content plan: a community profile should expose the
            response loop ("what people did with what I made"). This block is
            owner-only — likes/comments are private and never shown to visitors.
          */}
          {profile.owner ? (
            <section className="rounded-card border border-border/70 bg-card p-5">
              <h2 className="text-caption font-medium tracking-[0.06em] text-muted-foreground">
                社区回应
              </h2>
              <ul className="mt-3 flex flex-col divide-y divide-border/60">
                <li>
                  <Link
                    to="/me/likes"
                    className="focus-ring flex items-center justify-between gap-3 rounded-sm py-2 text-meta hover:text-accent-strong"
                  >
                    <span>喜欢过的内容</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
                <li>
                  <Link
                    to="/me/comments"
                    className="focus-ring flex items-center justify-between gap-3 rounded-sm py-2 text-meta hover:text-accent-strong"
                  >
                    <span>参与过的讨论</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
                <li>
                  <Link
                    to="/me/growth"
                    className="focus-ring flex items-center justify-between gap-3 rounded-sm py-2 text-meta hover:text-accent-strong"
                  >
                    <span>成长与徽章</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
