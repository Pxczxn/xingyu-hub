import { Link } from "react-router-dom";
import { Heart, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MomentView } from "@/api/moments/moments.types";
import { MOMENT_MEASURE } from "@/features/moments/moment-measure";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { staggerDelay } from "@/lib/stagger";

/*
 * A profile's public moments.
 *
 * Deliberately one whole-card link, no like button: this is a reading surface on
 * someone's profile, and the interactions live on the moment detail page. The
 * counts are informational — `MomentView` fills them from the same batched
 * aggregation as the main feed.
 *
 * The list is paged by the caller. `onLoadMore` is absent once the server says
 * there is no next page, so the control can never promise rows that do not exist.
 *
 * The body sits on {@link MOMENT_MEASURE} — the same 46rem the feed and the detail
 * page use. On a profile card the surface is wider than either, and a 15px line
 * stretched to the full column carries ~60 Chinese characters: the same "wall"
 * that constant was introduced to stop, only here.
 */
export function ProfileMoments({
  moments,
  onLoadMore,
  loadingMore = false,
  loadMoreError = null,
}: {
  moments: MomentView[];
  onLoadMore?: () => void;
  loadingMore?: boolean;
  loadMoreError?: string | null;
}) {
  if (moments.length === 0) {
    /* 与文章/系列空态同款：PageState 的视觉语言 + 一条能走的路。 */
    return (
      <div
        data-testid="profile-moments-empty"
        role="status"
        className="flex flex-col items-center gap-2 rounded-card border border-border bg-card p-6 text-center"
      >
        <p className="text-meta text-foreground-soft">还没有公开此刻。</p>
        <p className="text-caption text-foreground-soft">分享过的内容，会留在这里。</p>
      </div>
    );
  }

  return (
    <div>
      <ul className="grid list-none gap-3 p-0" data-testid="profile-moments-list">
        {moments.map((moment, index) => (
          <li
            key={moment.id}
            className="animate-rise-in min-w-0"
            style={{ animationDelay: staggerDelay(index) }}
          >
            <Link
              to={`/moments/${moment.id}`}
              className="focus-ring block overflow-hidden rounded-card border border-border/70 bg-card p-4 transition-colors hover:bg-surface-sunken/30 sm:p-6"
            >
              <span className="mb-2 flex flex-wrap items-center gap-x-2 text-meta text-foreground-soft">
                <time
                  dateTime={moment.createdAt}
                  title={formatDateTime(moment.createdAt) ?? undefined}
                >
                  {formatRelativeTime(moment.createdAt) ?? moment.createdAt}
                </time>
              </span>
              <p
                className={cn(
                  "whitespace-pre-wrap break-words text-card leading-7 text-primary",
                  MOMENT_MEASURE,
                )}
              >
                {moment.body}
              </p>
              <span className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-2 text-meta text-foreground-soft">
                <span
                  className="inline-flex items-center gap-1.5"
                  aria-label={`${moment.likeCount ?? 0} 次点赞`}
                >
                  <Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="tabular-nums">{moment.likeCount ?? 0}</span>
                </span>
                <span
                  className="inline-flex items-center gap-1.5"
                  aria-label={`${moment.commentCount ?? 0} 条评论`}
                >
                  <MessageSquare aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="tabular-nums">{moment.commentCount ?? 0}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {loadMoreError ? (
        <p
          role="alert"
          data-testid="profile-moments-load-more-error"
          className="mt-3 text-sm text-destructive"
        >
          {loadMoreError}
        </p>
      ) : null}
      {onLoadMore ? (
        <div className="mt-4 flex justify-end">
          <Button variant="outline" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? "正在加载…" : "加载更多此刻"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
