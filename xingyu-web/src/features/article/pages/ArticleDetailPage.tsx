import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUp, BookOpen, List } from "lucide-react";
import { articlesApi } from "@/api/articles/articles.api";
import type { ArticleDetail } from "@/api/articles/articles.types";
import { ApiError } from "@/api/client";
import { topicsApi } from "@/api/topics/topics.api";
import { usersApi } from "@/api/users/users.api";
import type { ProfileDetail } from "@/api/users/users.types";
import { useAuth } from "@/features/auth/auth.store";
import { ArticleContinueReading } from "@/features/article/components/ArticleContinueReading";
import { ArticleInteractions } from "@/features/article/components/ArticleInteractions";
import { GalaxyAffiliationCard } from "@/features/galaxies/components/GalaxyAffiliationCard";
import { ArticleOutline } from "@/features/article/components/ArticleOutline";
import { ReaderOutlineButton } from "@/features/article/components/ReaderOutlineButton";
import { CommentSection } from "@/features/article/components/CommentSection";
import { ReportLink } from "@/features/moderation/components/ReportLink";
import { ArticleMarkdownBody, extractArticleOutline } from "@/lib/article-markdown";
import { prepareArticleBodyForRead } from "@/lib/article-body-read";
import { PageState } from "@/components/shared/PageState";
import { ReaderSettingsButton, readerDocumentStats } from "@/components/layout";
import { READER_BODY_TYPOGRAPHY } from "@/lib/reader-body-typography";
import { useReaderPreferences } from "@/lib/reader-preferences";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { Button } from "@/components/ui/button";

type LoadState =
  | { kind: "loading" }
  | { kind: "notfound" }
  | { kind: "error" }
  | { kind: "ready"; article: ArticleDetail };

function TopScrollProgressBar() {
  const fillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, doc.scrollTop / max)) : 0;
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${ratio})`;
      }
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-[var(--shell-header-height)] z-rail h-0.5 bg-border/60"
    >
      <div
        ref={fillRef}
        className="h-full origin-left bg-accent"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}

export function ArticleDetailPage() {
  const { articleId = "" } = useParams<{ articleId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [authorProfile, setAuthorProfile] = useState<ProfileDetail | null>(null);
  const [followPending, setFollowPending] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [topicNameMap, setTopicNameMap] = useState<Record<string, string>>({});
  const [reloadKey, setReloadKey] = useState(0);
  const { fontSize, lineHeight, setFontSize, setLineHeight } = useReaderPreferences();

  useEffect(() => {
    if (!articleId) {
      setState({ kind: "notfound" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    articlesApi
      .getArticle(articleId)
      .then((article) => {
        if (active) setState({ kind: "ready", article });
      })
      .catch((err) => {
        if (!active) return;
        const status = err instanceof ApiError ? err.problem.status : 0;
        setState({ kind: status === 404 ? "notfound" : "error" });
      });
    return () => {
      active = false;
    };
  }, [articleId, reloadKey]);

  const article = state.kind === "ready" ? state.article : null;

  useEffect(() => {
    if (!article?.ownerUsername) {
      setAuthorProfile(null);
      return;
    }
    let active = true;
    usersApi
      .getProfile(article.ownerUsername)
      .then((profile) => {
        if (active) setAuthorProfile(profile);
      })
      .catch(() => {
        if (active) setAuthorProfile(null);
      });
    return () => {
      active = false;
    };
  }, [article?.ownerUsername]);

  useEffect(() => {
    if (!article?.topicSlugs?.length) return;
    let active = true;
    topicsApi
      .getTopics()
      .then((topics) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const t of topics) {
          map[t.slug] = t.name;
        }
        setTopicNameMap(map);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [article?.topicSlugs]);

  const handleToggleFollow = useCallback(async () => {
    if (!article) return;
    if (!isAuthenticated) {
      navigate(`/login?returnTo=${encodeURIComponent(location.pathname)}`);
      return;
    }
    if (followPending) return;
    const wasFollowing = authorProfile?.following === true;
    setFollowError(null);
    setFollowPending(true);
    try {
      if (wasFollowing) {
        await usersApi.unfollowUser(article.ownerUsername);
      } else {
        await usersApi.followUser(article.ownerUsername);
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
  }, [article, authorProfile?.following, followPending, isAuthenticated, location.pathname, navigate]);

  useEffect(() => {
    if (state.kind !== "ready" || !location.hash) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    target?.scrollIntoView({ block: "start" });
  }, [state.kind, location.hash]);

  const prepared = useMemo(
    () => (article ? prepareArticleBodyForRead(article.body) : null),
    [article],
  );
  const outline = useMemo(
    () => (prepared ? extractArticleOutline(prepared.markdown) : []),
    [prepared],
  );
  const stats = useMemo(
    () => (prepared ? readerDocumentStats(prepared.markdown) : { paragraphs: 0, characters: 0 }),
    [prepared],
  );

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "notfound") {
    return (
      <PageState
        kind="empty"
        title="文章不存在或未公开"
        description="它可能已被删除，或你没有查看权限。"
      />
    );
  }
  if (state.kind === "error" || !article) {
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

  const bodyStyle = {
    "--reading-body-size": `${fontSize}px`,
    "--reader-line-height": String(lineHeight),
  } as CSSProperties;

  const authorName = article.ownerDisplayName?.trim() || article.ownerUsername;
  const authorInitial = authorName.slice(0, 1).toUpperCase();
  const readMinutes = Math.max(1, Math.round(stats.characters / 400));

  function handleBackToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const authorCard = (
    <section className="rounded-card border border-border/70 bg-card p-4">
      <div className="flex items-center gap-3">
        <Link
          to={`/u/${encodeURIComponent(article.ownerUsername)}`}
          aria-hidden="true"
          tabIndex={-1}
          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/10 text-meta font-semibold text-primary ring-1 ring-accent/10"
        >
          {authorProfile?.avatar ? (
            <img src={authorProfile.avatar} alt="" className="h-full w-full object-cover" />
          ) : (
            authorInitial
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            to={`/u/${encodeURIComponent(article.ownerUsername)}`}
            className="focus-ring block truncate rounded-sm text-meta font-semibold text-primary transition-colors hover:text-accent-strong"
          >
            {authorName}
          </Link>
          <p className="truncate text-caption text-muted-foreground">
            @{article.ownerUsername}
          </p>
        </div>
      </div>

      {authorProfile?.bio ? (
        <p className="mt-2.5 line-clamp-2 text-caption leading-relaxed text-foreground-soft">
          {authorProfile.bio}
        </p>
      ) : null}

      <div className="mt-3 grid grid-cols-3 divide-x divide-border/60 rounded-md bg-surface-sunken/60 py-2 text-center">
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

      {!article.owner ? (
        <Button
          type="button"
          size="sm"
          variant={authorProfile?.following ? "outline" : "default"}
          className="mt-3 w-full"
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
  );

  return (
    <article className="pb-10">
      <TopScrollProgressBar />

      {/*
       * 三栏阅读结构：左栏（作者 + 有才显的目录 + 继续阅读）| 中栏（文章白卡 + 评论）。
       *
       * 2026-12-14：右栏（评论）撤销后，中栏不能再吃满 `1fr` —— 正文自身 capped
       * 在 `--reading-measure`（68ch），吃满 1fr 会在白卡右侧留下约 300px 的空
       * 卡面。现在第二轨直接按「正文 + 卡片左右内边距」定宽，整组 `justify-center`
       * 居中：正文与卡片同宽同轴，宽屏不再有半张空卡。
       */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[248px_minmax(0,calc(var(--reading-measure)+5rem))] xl:justify-center">
        {/* 左栏 */}
        <aside
          aria-label="作者与继续阅读"
          className="hidden space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:sticky xl:top-[calc(var(--shell-header-height)+2rem)] xl:block xl:self-start xl:max-h-[calc(100vh-var(--shell-header-height)-3rem)] xl:overflow-y-auto"
        >
          {authorCard}

          {outline.length > 0 ? (
            <section className="rounded-card border border-border/70 bg-card p-4">
              <h2 className="flex items-center gap-1.5 text-caption font-medium tracking-[0.06em] text-muted-foreground">
                <List className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                <span>目录</span>
              </h2>
              <div className="mt-2.5 max-h-[30vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <ArticleOutline items={outline} rail hideEyebrow />
              </div>
            </section>
          ) : null}

          <div className="rounded-card border border-border/70 bg-card p-4">
            <ArticleContinueReading article={article} variant="rail" />
          </div>
        </aside>

        {/* 中栏：纯粹文章白卡 + 窄屏回退块 */}
        <div className="min-w-0 space-y-6">
          <div className="flex items-center justify-between gap-4 xl:hidden">
            <Link
              to="/discover?type=ARTICLE"
              className="focus-ring inline-flex items-center gap-1.5 rounded-sm text-meta text-muted-foreground transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              <span>返回文章广场</span>
            </Link>

            <div className="flex items-center gap-2">
              {outline.length > 0 ? <ReaderOutlineButton items={outline} /> : null}
              <ReaderSettingsButton
                size="sm"
                fontSize={fontSize}
                onFontSize={setFontSize}
                lineHeight={lineHeight}
                onLineHeight={setLineHeight}
              />
            </div>
          </div>

          <div className="rounded-card border border-border/80 bg-card px-5 py-7 sm:px-8 sm:py-9 xl:px-10 xl:py-9">
            <header>
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/discover?type=ARTICLE"
                    className="focus-ring hidden items-center gap-1 rounded-sm text-caption text-muted-foreground transition-colors hover:text-primary xl:inline-flex"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                    <span>返回文章</span>
                  </Link>
                  {article.topicSlugs && article.topicSlugs.length > 0 ? (
                    <>
                      <span aria-hidden className="hidden text-border xl:inline">
                        ·
                      </span>
                      <ul className="flex flex-wrap gap-1.5">
                        {article.topicSlugs.map((slug) => (
                          <li key={slug}>
                            <Link
                              to={`/topics/${slug}`}
                              className="focus-ring inline-block rounded-chip border border-border/70 bg-surface-sunken/70 px-2.5 py-0.5 text-caption text-foreground-soft transition-colors hover:border-foreground/25 hover:text-primary"
                            >
                              #{topicNameMap[slug] ?? slug}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </div>

                <div className="hidden shrink-0 xl:block">
                  <ReaderSettingsButton
                    size="sm"
                    fontSize={fontSize}
                    onFontSize={setFontSize}
                    lineHeight={lineHeight}
                    onLineHeight={setLineHeight}
                  />
                </div>
              </div>

              {/* 用户写的标题可能是长英文/URL：`break-words` 让窄屏折行，而不是把整页顶出横向滚动。 */}
              <h1 className="mt-3 text-h1 leading-tight text-primary break-words">{article.title}</h1>

              {article.summary ? (
                <p className="mt-4 text-base leading-[1.7] text-muted-foreground">
                  {article.summary}
                </p>
              ) : null}

              <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted-foreground">
                <Link
                  to={`/u/${encodeURIComponent(article.ownerUsername)}`}
                  className="focus-ring rounded-sm font-medium text-foreground-soft transition-colors hover:text-primary xl:hidden"
                >
                  {authorName}
                </Link>
                <span aria-hidden className="xl:hidden">
                  ·
                </span>
                {article.publishedAt ? (
                  <>
                    <time
                      dateTime={article.publishedAt}
                      title={formatDateTime(article.publishedAt) ?? undefined}
                      className="tabular-nums"
                    >
                      {formatRelativeTime(article.publishedAt) ?? formatDateTime(article.publishedAt)}
                    </time>
                    <span aria-hidden>·</span>
                  </>
                ) : null}
                <span className="tabular-nums">约 {stats.characters} 字</span>
                <span aria-hidden>·</span>
                <span className="tabular-nums">预计阅读 {readMinutes} 分钟</span>
              </p>

              <div aria-hidden className="mt-6 border-b border-border/70" />
            </header>

            {article.coverUrl ? (
              <img
                src={article.coverUrl}
                alt=""
                className="mt-7 aspect-[16/9] w-full rounded-card border border-border object-cover"
              />
            ) : null}

            <div
              className={cn("mt-8 max-w-[var(--reading-measure)]", READER_BODY_TYPOGRAPHY)}
              style={bodyStyle}
            >
              <ArticleMarkdownBody body={prepared?.markdown ?? article.body} />

              {prepared?.recoveredFromHtml ? (
                <p className="mt-4 text-meta text-muted-foreground">
                  （本文正文来自旧版富文本，已自动转换为 Markdown 渲染）
                </p>
              ) : null}
            </div>

            {article.seriesContexts.length > 0 ? (
              <div className="mt-8 rounded-card border border-border/70 bg-surface-sunken/50 px-4 py-3.5">
                <p className="flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                  <span>收录于星册</span>
                </p>
                <ul className="mt-2 flex list-none flex-col gap-1.5 p-0 text-meta">
                  {article.seriesContexts.map((series) => (
                    <li key={series.id}>
                      <Link
                        to={`/series/${encodeURIComponent(series.id)}`}
                        className="focus-ring inline-block rounded-sm font-medium text-primary transition-colors hover:text-accent-strong"
                      >
                        {series.title} · 第 {series.position} 章
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <GalaxyAffiliationCard objectType="ARTICLE" objectId={article.id} className="mt-6" />

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border/70 pt-6">
              <ArticleInteractions objectType="ARTICLE" objectId={article.id} />
              <div className="ml-auto flex items-center gap-4">
                <ReportLink objectType="ARTICLE" objectId={article.id} hidden={article.owner} />
                <button
                  type="button"
                  onClick={handleBackToTop}
                  className="focus-ring inline-flex items-center gap-1 rounded-sm text-meta text-muted-foreground transition-colors hover:text-primary"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  <span>返回顶部</span>
                </button>
              </div>
            </footer>
          </div>

          {/*
           * 评论区**只在这里**，所有宽度一个位置。
           *
           * 2026-12-14：此前 ≥1440 时评论被搬进 300px 的右栏（`variant="rail"`），
           * <1440 才落在正文末尾。同一段讨论在两种屏幕上是两个位置，而且
           * 300px 宽的栏里长评论几乎读不成行——读者反馈"反人类"。
           * 现在统一跟在正文之后：阅读线一致，长对话有全文宽度，
           * `#comments-heading` 也只剩一个锚点（发现页浮层跳过来不会落空）。
           */}
          <div className="xl:hidden">{authorCard}</div>
          <div className="rounded-card border border-border/80 bg-card px-5 py-6 sm:px-8 sm:py-7">
            <CommentSection objectType="ARTICLE" objectId={article.id} />
          </div>
          <div className="rounded-card border border-border/80 bg-card px-5 py-6 sm:px-8 sm:py-7 xl:hidden">
            <ArticleContinueReading article={article} />
          </div>
        </div>
      </div>
    </article>
  );
}
