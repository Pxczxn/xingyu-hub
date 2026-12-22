import { useEffect, useMemo, useState } from "react";
import { articlesApi } from "@/api/articles/articles.api";
import { seriesApi } from "@/api/series/series.api";
import { momentsApi } from "@/api/moments/moments.api";
import type { ArticleDetail } from "@/api/articles/articles.types";
import type { PublicSeriesDetail } from "@/api/series/series.types";
import type { MomentView } from "@/api/moments/moments.types";
import type { ContentSummary } from "@/api/common.types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DiscoverReadingPanel } from "./DiscoverReadingPanel";
import { DiscoverMomentPanel } from "./DiscoverMomentPanel";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, Loader2, MessageSquare } from "lucide-react";
import { Link } from "react-router-dom";
import { contentHref } from "@/components/shared/ContentCard";
import { extractArticleOutline } from "@/lib/article-markdown";
import { prepareArticleBodyForRead } from "@/lib/article-body-read";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { interactionsApi } from "@/api/interactions/interactions.api";
import type { CommentItem } from "@/api/interactions/interactions.types";
import { cn } from "@/lib/cn";

/*
 * A reading sheet, not a second article page.
 *
 * It carries the outline and the body. The full comment section stays on the
 * article page: this body is 5,000+ px tall, so a thread parked under it sat six
 * screens below the sheet's viewport, and duplicated the article page's own
 * CommentSection (login prompt, loading/empty/error states, "view all").
 *
 * What remains here is a three-comment excerpt, read from the public
 * `/comments/preview/{type}/{id}` endpoint (no auth, max three, ARTICLE and
 * SERIES only) — the same excerpt CommentSection already shows guests. It gives
 * "看看别人的意见？" something to point at without rebuilding a thread, and the
 * closing row carries the reader to the real discussion.
 */

interface DiscoverReadingSheetProps {
  item: ContentSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DiscoverReadingSheet({ item, open, onOpenChange }: DiscoverReadingSheetProps) {
  const [detailContent, setDetailContent] = useState<
    ArticleDetail | PublicSeriesDetail | MomentView | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const isSeriesType = item?.objectType === "SERIES";
  const isMomentType = item?.objectType === "MOMENT";


  // Load detail content
  useEffect(() => {
    if (!open || !item) {
      setDetailContent(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setDetailContent(null);

    const request = isMomentType
      ? momentsApi.getById(item.id)
      : isSeriesType
        ? seriesApi.getPublicById(item.id)
        : articlesApi.getArticle(item.id);

    request
      .then((content) => {
        if (active) setDetailContent(content);
      })
      .catch(() => {
        if (active) setError("加载内容失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, item?.id, isSeriesType, isMomentType, retryKey]);

  /*
   * Comment excerpt. Only fetched when the summary already claims comments
   * exist: a zero-comment article would otherwise pay a request to render
   * nothing, and `commentCount === undefined` (search and topic entries do not
   * fill it) means we cannot tell, so we keep the neutral CTA instead of
   * guessing. MOMENT is skipped — the preview endpoint only serves ARTICLE and
   * SERIES and 404s for anything else.
   */
  const [preview, setPreview] = useState<CommentItem[] | null>(null);
  const previewObjectId = item?.id;
  const previewType = (item?.objectType ?? "ARTICLE").toUpperCase();
  const previewable = previewType === "ARTICLE" || previewType === "SERIES";
  const previewEligible =
    previewable && typeof item?.commentCount === "number" && item.commentCount > 0;

  useEffect(() => {
    if (!open || !previewObjectId || !previewEligible) {
      setPreview(null);
      return;
    }
    let active = true;
    interactionsApi
      .getCommentPreview(previewType, previewObjectId)
      .then((items) => {
        if (active) setPreview(items.length > 0 ? items : null);
      })
      .catch(() => {
        // A preview failure must not break the body: drop back to the card CTA.
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [open, previewObjectId, previewType, previewEligible]);

  const hasOutline = useMemo(() => {
    if (!detailContent || !("body" in detailContent)) return false;
    const prepared = prepareArticleBodyForRead(detailContent.body);
    return extractArticleOutline(prepared.markdown).length > 0;
  }, [detailContent]);

  if (!item) return null;

  /*
   * Hand-off copy. `commentCount` is optional on ContentSummary (home rails fill
   * it, search and topics do not), so "unknown" gets its own wording rather than
   * claiming there are no comments.
   */
  const commentCount = item.commentCount;
  const hasComments = typeof commentCount === "number" && commentCount > 0;
  const ctaTitle = hasComments
    ? "看看别人的意见？"
    : commentCount === 0
      ? "还没有人开口，来第一个？"
      : "想看看大家的看法？";
  const ctaMeta = hasComments
    ? `${commentCount} 条评论在文章页，去读完整讨论`
    : commentCount === 0
      ? "去文章页说两句"
      : "评论都在文章页";
  /* When the excerpt already holds every comment, "查看全部 N 条" would send the
     reader to look at what they just read; only then offer the reply instead. */
  const moreLabel =
    typeof commentCount !== "number"
      ? "查看全部并参与讨论"
      : commentCount <= (preview?.length ?? 0)
        ? "看完想说两句？"
        : `查看全部 ${commentCount} 条，也能说两句`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* `data-sheet-variant` lets the stylesheet collapse the outline column for
          content that has no outline (a moment), instead of sizing by guess. */}
      <DialogContent
        data-sheet-variant={
          isMomentType ? "moment" : isSeriesType || hasOutline ? "reading" : "compact"
        }
        className="discover-reading-sheet flex max-h-[90vh] max-w-[min(1080px,95vw)] flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{item.title}</DialogTitle>
        </DialogHeader>

        {/* 头部信息栏 */}
        {!loading && !error && detailContent && (
          <div className="border-b border-border/70 bg-card px-4 py-4 pr-12 sm:px-6 sm:py-5 sm:pr-14 md:px-8 md:pr-14">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="mb-2.5 line-clamp-2 text-balance text-h1 text-primary">
                  {item.title}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted-foreground">
                  {item.authorName && (() => {
                    const authorUsername =
                      "ownerUsername" in detailContent
                        ? detailContent.ownerUsername
                        : "author" in detailContent
                          ? detailContent.author.username
                          : null;
                    const initial = item.authorName.slice(0, 1).toUpperCase();
                    return (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-caption font-semibold text-primary"
                        >
                          {initial}
                        </span>
                        {authorUsername ? (
                          <Link
                            to={`/u/${encodeURIComponent(authorUsername)}`}
                            className="font-medium text-foreground-soft transition-colors hover:text-accent-strong"
                          >
                            {item.authorName}
                          </Link>
                        ) : (
                          <span className="font-medium text-foreground-soft">{item.authorName}</span>
                        )}
                      </span>
                    );
                  })()}
                  <span
                    className={cn(
                      "rounded-chip px-2 py-0.5 text-caption font-medium",
                      item.objectType === "SERIES"
                        ? "bg-accent-soft text-accent-strong"
                        : "bg-surface-sunken text-muted-foreground",
                    )}
                  >
                    {item.objectType === "SERIES"
                      ? "星册"
                      : item.objectType === "MOMENT"
                        ? "此刻"
                        : "文章"}
                  </span>
                  {item.updatedAt && (
                    <time
                      className="text-caption tabular-nums"
                      dateTime={item.updatedAt}
                      title={formatDateTime(item.updatedAt) ?? undefined}
                    >
                      {formatRelativeTime(item.updatedAt) ?? formatDateTime(item.updatedAt)}
                    </time>
                  )}
                </div>
              </div>
              <Button asChild size="sm" className="shrink-0 self-start sm:self-auto">
                <Link to={contentHref(item)}>
                  查看详情
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        )}

        {/* 内容区域带滚动：lg 下 discover-reader 把正文放左、目录放右。 */}
        <div data-reading-scroll className="min-h-0 flex-1 overflow-y-auto">
          <div className="discover-reader px-4 py-5 sm:px-6 sm:py-6 md:px-10 md:py-8">
            {loading && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="size-6 animate-spin text-muted-foreground" />
              </div>
            )}

            {error && (
              <div className="flex flex-col items-center justify-center gap-4 py-12">
                <p className="text-sm text-destructive">{error}</p>
                <Button variant="outline" size="sm" onClick={() => setRetryKey((k) => k + 1)}>
                  重试
                </Button>
              </div>
            )}

            {!loading && !error && detailContent && (
              <>
                {isMomentType ? (
                  <DiscoverMomentPanel moment={detailContent as MomentView} />
                ) : (
                  <DiscoverReadingPanel
                    content={detailContent as ArticleDetail | PublicSeriesDetail}
                  />
                )}

                {preview ? (
                  /*
                   * Excerpt, then one row to the rest. Not a card: three
                   * comments are already a block of text, and wrapping them in
                   * another surface would turn the end of the sheet into a
                   * second panel. Hairlines keep it reading as one column.
                   */
                  <section
                    aria-label="评论摘要"
                    className="discover-sheet-preview mt-8 rounded-card border border-border/70 bg-surface-sunken/40 p-5"
                  >
                    <h3 className="discover-sheet-preview-heading flex items-center gap-1.5 text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                      <span>评论</span>
                      {typeof commentCount === "number" && commentCount > 0 && (
                        <span aria-hidden>· {commentCount}</span>
                      )}
                    </h3>
                    <ul className="flex flex-col divide-y divide-border/50">
                      {preview.map((comment) => {
                        const commenterName = comment.authorUsername || "匿名";
                        const commenterInitial = commenterName.slice(0, 1).toUpperCase();
                        return (
                          <li key={comment.id} className="py-3.5 first:pt-2.5 last:pb-2.5">
                            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                              <span
                                aria-hidden="true"
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground"
                              >
                                {commenterInitial}
                              </span>
                              {comment.authorUsername ? (
                                <Link
                                  to={`/u/${comment.authorUsername}`}
                                  className="font-medium text-foreground-soft transition-colors hover:text-accent-strong"
                                >
                                  {comment.authorUsername}
                                </Link>
                              ) : (
                                <span className="font-medium text-foreground-soft">匿名</span>
                              )}
                              <time dateTime={comment.createdAt} className="tabular-nums">
                                {formatRelativeTime(comment.createdAt) ?? ""}
                              </time>
                            </div>
                            <p className="line-clamp-4 whitespace-pre-wrap break-words pl-7 text-meta leading-[1.7] text-foreground/90">
                              {comment.body}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                    <Link
                      to={`${contentHref(item)}#comments-heading`}
                      className="discover-sheet-more group mt-1 flex items-center gap-3 border-t border-border/60 pt-3.5 text-meta transition-colors"
                    >
                      <span className="min-w-0 flex-1 text-muted-foreground transition-colors group-hover:text-foreground">
                        {moreLabel}
                      </span>
                      <span className="shrink-0 font-medium text-accent-strong">
                        去文章页 →
                      </span>
                    </Link>
                  </section>
                ) : (
                  <Link
                    to={`${contentHref(item)}#comments-heading`}
                    className="discover-sheet-cta group mt-10 flex items-center gap-4 rounded-xl border border-border/60 bg-muted/40 px-6 py-5 transition-colors hover:border-border hover:bg-muted"
                  >
                    <MessageSquare
                      className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-accent-strong"
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-foreground">{ctaTitle}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{ctaMeta}</p>
                    </div>
                    <span className="shrink-0 text-sm font-medium text-accent-strong">
                      去看看 →
                    </span>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
