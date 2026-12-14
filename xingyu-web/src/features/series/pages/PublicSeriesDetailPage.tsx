import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  PenLine,
  Sparkles,
} from "lucide-react";
import { ApiError } from "@/api/client";
import { seriesApi } from "@/api/series/series.api";
import type {
  PublicSeriesDetail,
  PublicSeriesSummary,
  SeriesReadingProgress,
} from "@/api/series/series.types";
import { usersApi } from "@/api/users/users.api";
import type { ProfileDetail } from "@/api/users/users.types";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { SeriesCover } from "@/components/visual/SeriesCover";
import { GalaxyAffiliationCard } from "@/features/galaxies/components/GalaxyAffiliationCard";
import { useAuth } from "@/features/auth/auth.store";
import { cn } from "@/lib/cn";

type LoadState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error" }
  | { kind: "ready"; series: PublicSeriesDetail };

type ProgressState = "idle" | "loading" | "ready" | "error";

type DiscoverState =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "ready"; all: PublicSeriesSummary[] };

const PANEL_ITEM_LIMIT = 3;

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

function authorLabel(series: PublicSeriesSummary | PublicSeriesDetail): string {
  return series.author.displayName?.trim() || `@${series.author.username}`;
}

export function PublicSeriesDetailPage() {
  const { seriesId = "" } = useParams<{ seriesId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [subscribePending, setSubscribePending] = useState(false);
  const [subscribeError, setSubscribeError] = useState<string | null>(null);
  const [progress, setProgress] = useState<SeriesReadingProgress | null>(null);
  const [progressState, setProgressState] = useState<ProgressState>("idle");
  const [discover, setDiscover] = useState<DiscoverState>({ kind: "loading" });
  const [discoverKey, setDiscoverKey] = useState(0);

  const [authorProfile, setAuthorProfile] = useState<ProfileDetail | null>(null);
  const [followPending, setFollowPending] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);

  useEffect(() => {
    if (!seriesId) {
      setState({ kind: "unavailable" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    setSubscribed(null);
    setSubscribeError(null);
    seriesApi
      .getPublicById(seriesId)
      .then((series) => {
        if (!active) return;
        setState({ kind: "ready", series });
        setSubscribed(series.hasSubscribed ?? null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({ kind: isNotFound(err) ? "unavailable" : "error" });
      });
    return () => {
      active = false;
    };
  }, [seriesId, reloadKey]);

  const seriesAuthorUsername = state.kind === "ready" ? state.series.author.username : null;

  useEffect(() => {
    if (!seriesAuthorUsername) {
      setAuthorProfile(null);
      return;
    }
    let active = true;
    usersApi
      .getProfile(seriesAuthorUsername)
      .then((profile) => {
        if (active) setAuthorProfile(profile);
      })
      .catch(() => {
        if (active) setAuthorProfile(null);
      });
    return () => {
      active = false;
    };
  }, [seriesAuthorUsername]);

  useEffect(() => {
    if (!isAuthenticated || !seriesId || state.kind !== "ready") {
      setProgress(null);
      setProgressState("idle");
      return;
    }
    let active = true;
    setProgressState("loading");
    seriesApi
      .getReadingProgress(seriesId)
      .then((next) => {
        if (!active) return;
        setProgress(next);
        setProgressState("ready");
      })
      .catch(() => {
        if (!active) return;
        setProgress(null);
        setProgressState("error");
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, seriesId, state.kind]);

  useEffect(() => {
    let active = true;
    setDiscover({ kind: "loading" });
    seriesApi
      .searchPublic({ limit: 30 })
      .then((page) => {
        if (active) setDiscover({ kind: "ready", all: page.items ?? [] });
      })
      .catch(() => {
        if (active) setDiscover({ kind: "failed" });
      });
    return () => {
      active = false;
    };
  }, [discoverKey]);

  const onToggleSubscribe = useCallback(async () => {
    if (state.kind !== "ready" || subscribed === null || subscribePending) return;
    const next = !subscribed;
    setSubscribePending(true);
    setSubscribeError(null);
    try {
      if (next) await seriesApi.subscribe(state.series.id);
      else await seriesApi.unsubscribe(state.series.id);
      setSubscribed(next);
    } catch {
      setSubscribeError("订阅状态未能保存，请稍后重试。");
    } finally {
      setSubscribePending(false);
    }
  }, [state, subscribed, subscribePending]);

  const handleToggleFollow = useCallback(async () => {
    if (state.kind !== "ready") return;
    if (!isAuthenticated) {
      navigate(`/login?returnTo=${encodeURIComponent(`/series/${state.series.id}`)}`);
      return;
    }
    if (followPending) return;
    const wasFollowing = authorProfile?.following === true;
    setFollowError(null);
    setFollowPending(true);
    try {
      if (wasFollowing) {
        await usersApi.unfollowUser(state.series.author.username);
      } else {
        await usersApi.followUser(state.series.author.username);
      }
      setAuthorProfile((prev) =>
        prev
          ? {
              ...prev,
              following: !wasFollowing,
              followerCount: Math.max(0, (prev.followerCount ?? 0) + (wasFollowing ? -1 : 1)),
            }
          : prev,
      );
    } catch {
      setFollowError("关注操作未完成，请稍后重试。");
    } finally {
      setFollowPending(false);
    }
  }, [authorProfile?.following, followPending, isAuthenticated, navigate, state]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "unavailable") {
    return (
      <PageState
        kind="empty"
        title="该星册不存在或尚未公开"
        description="可能已归档或链接有误。"
      />
    );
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

  const { series } = state;
  const chapters = [...(series.chapters ?? [])].sort((a, b) => a.position - b.position);

  const resumeArticleId =
    progress?.readingHistoryEnabled === false ? null : (progress?.chapterArticleId ?? null);
  const resumeIndex = resumeArticleId ? (progress?.chapterIndex ?? null) : null;
  const readHref = resumeArticleId
    ? `/series/${encodeURIComponent(series.id)}/read?chapter=${encodeURIComponent(resumeArticleId)}`
    : `/series/${encodeURIComponent(series.id)}/read`;

  const positionLine =
    resumeArticleId && resumeIndex !== null
      ? `上次读到第 ${resumeIndex} / ${progress?.chapterCount ?? chapters.length} 章`
      : progressState === "error"
        ? "阅读进度暂时无法读取"
        : !isAuthenticated
          ? "登录后记录阅读位置"
          : progressState === "loading"
            ? "正在读取阅读进度"
            : "尚未开始阅读";

  const resumeChapterCount = resumeIndex !== null ? (progress?.chapterCount ?? chapters.length) : 0;
  const resumePercent =
    resumeIndex !== null && resumeChapterCount > 0
      ? Math.min(100, Math.round((resumeIndex / resumeChapterCount) * 100))
      : null;

  const catalogue = discover.kind === "ready" ? discover.all : [];
  const others = catalogue
    .filter((item) => item.id !== series.id && item.author.username === series.author.username)
    .slice(0, PANEL_ITEM_LIMIT);

  const relatedPool = catalogue.filter(
    (item) => item.id !== series.id && item.author.username !== series.author.username,
  );
  const sameCategory = series.category
    ? relatedPool.filter((item) => item.category === series.category)
    : [];
  const otherCategory = series.category
    ? relatedPool.filter((item) => item.category !== series.category)
    : relatedPool;
  const related = [...sameCategory, ...otherCategory].slice(0, PANEL_ITEM_LIMIT);

  const authorName = authorLabel(series);
  const authorInitial = authorName.replace(/^@/, "").charAt(0).toUpperCase();

  return (
    <article className="pb-10">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
        {/* 左主列：系列头卡 + 章节目录卡 */}
        <div className="min-w-0 space-y-6">
          {/* 系列头卡 */}
          <section
            aria-label="当前星册"
            className="rounded-card border border-border/80 bg-card p-6 sm:p-8"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/series"
                className="focus-ring inline-flex items-center gap-1 rounded-sm text-caption text-muted-foreground transition-colors hover:text-primary"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                <span>返回星册广场</span>
              </Link>
              {series.category ? (
                <span className="rounded-chip border border-border/70 bg-surface-sunken/70 px-2.5 py-0.5 text-caption text-foreground-soft">
                  {series.category}
                </span>
              ) : null}
            </div>

            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div className="w-[116px] shrink-0 sm:w-[132px]">
                <SeriesCover
                  stableKey={`${series.id}:${series.slug}`}
                  title={series.title}
                  coverUrl={series.coverUrl}
                  variant="jacket"
                />
              </div>

              <div className="min-w-0 flex-1">
                <h1 className="text-h1 leading-tight text-primary break-words">{series.title}</h1>

                <p className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted-foreground">
                  <Link
                    to={`/u/${encodeURIComponent(series.author.username)}`}
                    className="focus-ring rounded-sm font-medium text-foreground-soft transition-colors hover:text-accent-strong"
                  >
                    {authorName}
                  </Link>
                  <span aria-hidden className="text-border">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <BookOpen className="h-3.5 w-3.5 text-foreground-subtle" aria-hidden />
                    共 {chapters.length} 章
                  </span>
                  <span aria-hidden className="text-border">
                    ·
                  </span>
                  <span>{positionLine}</span>
                </p>

                <p className="mt-3.5 text-meta leading-relaxed text-foreground-soft">
                  {series.description || "该星册暂未提供简介。"}
                </p>

                {resumePercent !== null ? (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={resumeChapterCount}
                    aria-valuenow={resumeIndex ?? 0}
                    aria-label={`已读到第 ${resumeIndex} 章，共 ${resumeChapterCount} 章`}
                    className="mt-4 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-surface-sunken"
                  >
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{ width: `${resumePercent}%` }}
                    />
                  </div>
                ) : null}

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {chapters.length > 0 ? (
                    <Button asChild className="h-9 px-4">
                      <Link to={readHref}>
                        {resumeArticleId ? "继续阅读" : "开始阅读"}
                        <ArrowRight aria-hidden className="h-4 w-4" />
                      </Link>
                    </Button>
                  ) : null}

                  {!isAuthenticated ? (
                    <Button asChild variant="outline" className="h-9 px-4">
                      <Link to={`/login?returnTo=${encodeURIComponent(`/series/${series.id}`)}`}>
                        登录后订阅
                      </Link>
                    </Button>
                  ) : subscribed !== null ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 px-4"
                      disabled={subscribePending}
                      aria-pressed={subscribed}
                      onClick={() => void onToggleSubscribe()}
                    >
                      {subscribed ? <Check aria-hidden className="h-4 w-4" /> : null}
                      {subscribed ? "已订阅" : "订阅星册"}
                    </Button>
                  ) : null}
                </div>

                {subscribeError ? (
                  <p role="alert" className="mt-2.5 text-caption text-destructive">
                    {subscribeError}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* 章节目录卡 */}
          <section
            id="series-chapters"
            aria-labelledby="series-chapters-heading"
            className="rounded-card border border-border/80 bg-card p-6 sm:p-8"
          >
            <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-4">
              <div className="flex items-center gap-2.5">
                <h2 id="series-chapters-heading" className="text-h2 font-semibold text-primary">
                  章节目录
                </h2>
                <span className="rounded-chip bg-surface-sunken px-2 py-0.5 text-caption tabular-nums text-muted-foreground">
                  {String(chapters.length).padStart(2, "0")} 章
                </span>
              </div>
              <span className="hidden text-caption text-muted-foreground sm:inline">
                按作者编排顺序阅读
              </span>
            </div>

            {chapters.length === 0 ? (
              <div className="pt-4">
                <PageState kind="empty" title="暂无章节" description="章节发布后会显示在这里。" />
              </div>
            ) : (
              <ol className="divide-y divide-border/50">
                {chapters.map((chapter, index) => {
                  const isResume =
                    resumeArticleId !== null && chapter.articleId === resumeArticleId;
                  return (
                    <li key={chapter.id}>
                      <Link
                        to={`/series/${encodeURIComponent(series.id)}/read?chapter=${encodeURIComponent(chapter.articleId)}`}
                        className={cn(
                          "group focus-ring -mx-3 flex items-center gap-4 rounded-md px-3 py-3.5 transition-colors hover:bg-surface-sunken/70",
                          isResume && "bg-accent-soft/40",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "w-7 shrink-0 text-meta font-semibold tabular-nums",
                            isResume ? "text-accent-strong" : "text-muted-foreground/60",
                          )}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-medium text-primary transition-colors group-hover:text-accent-strong">
                            {chapter.title?.trim() || `第 ${chapter.position} 章`}
                          </span>
                        </span>
                        {isResume ? (
                          <span className="shrink-0 rounded-chip bg-accent-soft px-2 py-0.5 text-caption font-medium text-accent-strong">
                            上次阅读
                          </span>
                        ) : null}
                        <ChevronRight
                          aria-hidden
                          className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-strong"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* 右侧 300px 吸顶栏 */}
        <aside
          aria-label="作者与延伸发现"
          className="space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-[calc(var(--shell-header-height)+2rem)] lg:self-start lg:max-h-[calc(100vh-var(--shell-header-height)-3rem)] lg:overflow-y-auto"
        >
          {/* 作者名片卡 */}
          <section className="rounded-card border border-border/70 bg-card p-5">
            <div className="flex items-center gap-3">
              <Link
                to={`/u/${encodeURIComponent(series.author.username)}`}
                aria-hidden="true"
                tabIndex={-1}
                className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/10 text-meta font-semibold text-primary ring-1 ring-accent/10"
              >
                {series.author.avatar || authorProfile?.avatar ? (
                  <img
                    src={series.author.avatar || authorProfile?.avatar || ""}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  authorInitial
                )}
              </Link>
              <div className="min-w-0 flex-1">
                <Link
                  to={`/u/${encodeURIComponent(series.author.username)}`}
                  className="focus-ring block truncate rounded-sm text-meta font-semibold text-primary transition-colors hover:text-accent-strong"
                >
                  {authorName}
                </Link>
                <p className="truncate text-caption text-muted-foreground">
                  @{series.author.username}
                </p>
              </div>
            </div>

            {authorProfile?.bio ? (
              <p className="mt-3 line-clamp-2 text-caption leading-relaxed text-foreground-soft">
                {authorProfile.bio}
              </p>
            ) : null}

            <div className="mt-4 grid grid-cols-3 divide-x divide-border/60 rounded-md bg-surface-sunken/60 py-2 text-center">
              <div>
                <div className="text-caption font-semibold tabular-nums text-primary">
                  {authorProfile?.articleCount ?? "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">文章</div>
              </div>
              <div>
                <div className="text-caption font-semibold tabular-nums text-primary">
                  {authorProfile?.seriesCount ?? "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">星册</div>
              </div>
              <div>
                <div className="text-caption font-semibold tabular-nums text-primary">
                  {authorProfile?.followerCount ?? "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">粉丝</div>
              </div>
            </div>

            {authorProfile?.owner !== true ? (
              <Button
                type="button"
                size="sm"
                variant={authorProfile?.following ? "outline" : "default"}
                className="mt-4 w-full"
                disabled={followPending}
                onClick={() => void handleToggleFollow()}
              >
                {authorProfile?.following ? "已关注" : "关注作者"}
              </Button>
            ) : null}

            {followError ? (
              <p role="alert" className="mt-2 text-caption text-destructive">
                {followError}
              </p>
            ) : null}
          </section>

          <GalaxyAffiliationCard objectType="SERIES" objectId={series.id} />

          {/* 单卡双区：TA 的其他系列 + 继续探索 */}
          <section
            aria-labelledby="series-author-more"
            className="overflow-hidden rounded-card border border-border/70 bg-card"
          >
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="series-author-more"
                  className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground"
                >
                  <PenLine className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                  <span>创作者的更多星册</span>
                </h2>
                <Link
                  to={`/u/${encodeURIComponent(series.author.username)}`}
                  className="focus-ring shrink-0 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                >
                  主页 ↗
                </Link>
              </div>

              {discover.kind === "loading" ? (
                <p className="mt-3 text-caption text-muted-foreground">加载中…</p>
              ) : discover.kind === "failed" ? (
                <div className="mt-3 flex items-center justify-between gap-2 text-caption text-muted-foreground">
                  <span>加载失败</span>
                  <button
                    type="button"
                    onClick={() => setDiscoverKey((k) => k + 1)}
                    className="text-accent-strong hover:underline"
                  >
                    重试
                  </button>
                </div>
              ) : others.length === 0 ? (
                <p className="mt-3 text-caption text-muted-foreground">暂无其他公开星册</p>
              ) : (
                <div className="mt-2.5 divide-y divide-border/50">
                  {others.map((item) => (
                    <WorkRow key={item.id} item={item} subtitle={`共 ${item.chapterCount} 章`} />
                  ))}
                </div>
              )}
            </div>

            <div
              aria-labelledby="series-explore"
              role="region"
              className="border-t border-border-strong/35 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="series-explore"
                  className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground"
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                  <span>继续探索</span>
                </h2>
                <Link
                  to="/series"
                  className="focus-ring shrink-0 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                >
                  全部 ↗
                </Link>
              </div>

              {discover.kind === "loading" ? (
                <p className="mt-3 text-caption text-muted-foreground">加载中…</p>
              ) : discover.kind === "failed" ? (
                <div className="mt-3 flex items-center justify-between gap-2 text-caption text-muted-foreground">
                  <span>加载失败</span>
                  <button
                    type="button"
                    onClick={() => setDiscoverKey((k) => k + 1)}
                    className="text-accent-strong hover:underline"
                  >
                    重试
                  </button>
                </div>
              ) : related.length === 0 ? (
                <p className="mt-3 text-caption text-muted-foreground">暂无更多公开星册</p>
              ) : (
                <div className="mt-2.5 divide-y divide-border/50">
                  {related.map((item) => (
                    <WorkRow
                      key={item.id}
                      item={item}
                      subtitle={`${authorLabel(item)} · ${item.chapterCount} 章`}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </article>
  );
}

function WorkRow({ item, subtitle }: { item: PublicSeriesSummary; subtitle: string }) {
  return (
    <Link
      to={`/series/${encodeURIComponent(item.id)}`}
      data-testid="series-rail-item"
      className="group focus-ring flex items-center gap-3 py-2.5 first:pt-1 last:pb-0"
    >
      <SeriesCover
        stableKey={`${item.id}:${item.slug}`}
        title={item.title}
        coverUrl={item.coverUrl}
        variant="poster"
        className="w-[38px] shrink-0"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-meta font-medium text-primary transition-colors group-hover:text-accent-strong">
          {item.title}
        </span>
        <span className="mt-0.5 block truncate text-caption text-muted-foreground">{subtitle}</span>
      </span>
      <ChevronRight
        aria-hidden
        className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-strong"
      />
    </Link>
  );
}
