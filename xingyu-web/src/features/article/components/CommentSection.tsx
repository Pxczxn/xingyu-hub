import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { interactionsApi } from "@/api/interactions/interactions.api";
import type { CommentItem } from "@/api/interactions/interactions.types";
import { useAuth } from "@/features/auth/auth.store";
import { buildLoginPath } from "@/features/auth/login-return-path";
import { ReportLink } from "@/features/moderation/components/ReportLink";
import { Button } from "@/components/ui/button";
import { resolveAvatarSrc } from "@/features/settings/avatar-file";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";

/*
 * Comments (Phase 1B).
 *
 * Verified on the real backend: GET /api/v1/comments/{type}/{id} requires auth
 * (401 for guests); POST /api/v1/comments works when authenticated.
 *
 * Guests therefore get no full list, but they are not left with nothing to go
 * on: GET /api/v1/comments/preview/{type}/{id} is public for ARTICLE and SERIES
 * (the interceptor allows exactly that path, and the service 404s for anything
 * else), returning at most three visible comments. The same endpoint already
 * backs the comment excerpt on discover cards, so a reader who saw a discussion
 * on a card finds it here rather than a bare "sign in to read".
 */

/** Object types the backend's public preview accepts (SocialService.listCommentPreview). */
const PREVIEW_OBJECT_TYPES = new Set(["ARTICLE", "SERIES"]);

/* Shared by the guest preview and the signed-in thread so signing in does not
   restyle the same comments. Title is the section step (18px); body is the
   16px card/body step; meta is the 14px meta step. */
const commentItemClass = "py-5 first:pt-0 last:pb-0";
const commentMetaClass = "mb-1.5 flex min-w-0 items-center gap-2 text-meta text-muted-foreground";
const commentBodyClass = "whitespace-pre-wrap break-words text-body leading-relaxed text-foreground";

function commentInitial(username?: string) {
  const name = username?.trim();
  return name ? name.slice(0, 1).toUpperCase() : "?";
}

function CommentAvatar({
  username,
  avatarUrl,
}: {
  username?: string;
  avatarUrl?: string | null;
}) {
  const avatarSrc = resolveAvatarSrc(avatarUrl);
  const avatar = avatarSrc ? (
    <img
      src={avatarSrc}
      alt=""
      className="h-8 w-8 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium text-foreground"
    >
      {commentInitial(username)}
    </span>
  );
  if (!username) return avatar;
  return (
    <Link to={`/u/${username}`} className="shrink-0" tabIndex={-1} aria-hidden>
      {avatar}
    </Link>
  );
}

function CommentTime({ value }: { value: string }) {
  return (
    <time dateTime={value} title={formatDateTime(value) ?? undefined} className="tabular-nums">
      {formatRelativeTime(value) ?? value}
    </time>
  );
}

function CommentRow({
  comment,
  report,
}: {
  comment: CommentItem;
  report?: ReactNode;
}) {
  return (
    <li className={commentItemClass}>
      <div className="flex gap-3">
        <CommentAvatar username={comment.authorUsername} avatarUrl={comment.authorAvatar} />
        <div className="min-w-0 flex-1">
          <div className={commentMetaClass}>
            {comment.authorUsername ? (
              <Link
                to={`/u/${comment.authorUsername}`}
                className="font-medium text-foreground transition-colors hover:text-accent-strong"
              >
                {comment.authorUsername}
              </Link>
            ) : (
              <span className="font-medium text-foreground">匿名</span>
            )}
            <CommentTime value={comment.createdAt} />
            {report}
          </div>
          <p className={commentBodyClass}>{comment.body}</p>
        </div>
      </div>
    </li>
  );
}

export function CommentSection({
  objectType = "ARTICLE",
  objectId,
  variant = "inline",
  showComposer = true,
  hideHeader = false,
  onCountChange,
}: {
  objectType?: string;
  objectId: string;
  /**
   * `inline` = the full-width block that closes an article page (24px heading,
   * 4-row composer). `rail` = the same section inside a 360px `ReaderFrame`
   * right track: 18px heading, 3-row composer, and the thread itself scrolls —
   * the rail does not, so there is still only one scroller in that column.
   */
  variant?: "inline" | "rail";
  showComposer?: boolean;
  hideHeader?: boolean;
  onCountChange?: (count: number) => void;
}) {
  const rail = variant === "rail";
  const listClass = cn(
    "flex flex-col divide-y divide-border/60",
    rail &&
      "max-h-[calc(100vh-var(--shell-header-height)-20rem)] overflow-y-auto overscroll-contain scrollbar-none pr-1",
  );
  const location = useLocation();
  const loginHref = buildLoginPath(`${location.pathname}${location.search}${location.hash}`);
  const { isAuthenticated, user } = useAuth();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [preview, setPreview] = useState<CommentItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      setPreview(null);
      return;
    }
    if (!PREVIEW_OBJECT_TYPES.has(objectType)) {
      setPreview(null);
      return;
    }
    let active = true;
    interactionsApi
      .getCommentPreview(objectType, objectId)
      .then((items) => {
        if (active) setPreview(items);
      })
      .catch(() => {
        // A preview failure must not block the sign-in path; fall back to the prompt.
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [objectType, objectId, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setLoading(true);
    setError(false);
    interactionsApi
      .getComments(objectType, objectId)
      .then((items) => {
        if (!active) return;
        setComments(items);
        onCountChange?.(items.length);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [objectType, objectId, isAuthenticated, reloadKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const created = await interactionsApi.createComment({ objectType, objectId, body: text });
      setComments((current) => {
        const next = [...current, created];
        onCountChange?.(next.length);
        return next;
      });
      setBody("");
    } catch {
      setSubmitError("评论发布失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="comments-heading"
      className={rail ? "flex flex-col gap-5" : "section-gap"}
      data-comments-section
    >
      {/* `scroll-mt-24`: the discover sheet links straight here; without it the
          heading lands under the sticky site header. */}
      {!hideHeader ? (
        <h2
          id="comments-heading"
          className={cn("scroll-mt-24", rail ? "text-h3 text-primary" : "section-heading")}
        >
          评论 {isAuthenticated && !loading ? `(${comments.length})` : ""}
        </h2>
      ) : null}

      {!isAuthenticated ? (
        <div>
          {preview && preview.length > 0 ? (
            /*
              Read-only excerpt: the three most recent visible comments, sharing
              the signed-in list's hairlines so the thread keeps one shape when
              the reader signs in. No report link — reporting needs a reporter.
            */
            <ul data-testid="comment-preview" className={listClass}>
              {preview.map((comment) => (
                <CommentRow key={comment.id} comment={comment} />
              ))}
            </ul>
          ) : null}
          {rail && !(preview && preview.length > 0) ? (
            /*
             * In the rail a bare sentence floats in 360px of emptiness and
             * reads as a failed load. A boxed prompt with a real button is the
             * honest version: the thread exists, it is simply behind the door.
             */
            <div className="rounded-xl border border-border/70 bg-muted/30 px-4 py-5">
              <p className="text-sm leading-relaxed text-muted-foreground">
                登录后参与评论
              </p>
              <Link
                to={loginHref}
                className="focus-ring mt-3 inline-flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:border-accent-line hover:text-accent-strong"
              >
                登录
              </Link>
            </div>
          ) : (
            <p
              className={
                preview && preview.length > 0
                  ? "mt-3 border-t border-border/60 pt-3 text-caption text-muted-foreground"
                  : "text-sm text-muted-foreground"
              }
            >
              <Link to={loginHref} className="font-medium text-accent-strong hover:underline">
                登录后参与评论
              </Link>
            </p>
          )}
        </div>
      ) : (
        <>
          {showComposer ? (
            <form onSubmit={submit} className="flex flex-col gap-2">
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                aria-label="评论内容"
                rows={rail ? 3 : 4}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
              {submitError ? (
                <p role="alert" className="text-sm text-destructive">
                  {submitError}
                </p>
              ) : null}
              <div>
                <Button type="submit" disabled={submitting || !body.trim()}>
                  {submitting ? "发布中…" : "发表评论"}
                </Button>
              </div>
            </form>
          ) : null}

          {loading ? (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              加载评论中…
            </p>
          ) : null}

          {!loading && error ? (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" data-testid="comments-error" className="text-sm text-destructive">
                评论加载失败
              </p>
              <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                重新加载评论
              </Button>
            </div>
          ) : null}

          {!loading && !error && comments.length === 0 ? (
            <p data-testid="comments-empty" className="text-sm text-muted-foreground">
              还没有评论，来抢沙发。
            </p>
          ) : null}

          {!loading && !error && comments.length > 0 ? (
            /*
              Hairlines, not cards. Every row used to be `rounded-lg border
              bg-card p-4` — the same surface as the empty state and the guest
              prompt above, so the surface carried no information at all, and a
              thread of ten comments read as ten boxes. A comment thread is one
              list with one left edge; the divider between items is the only
              structure it needs.
            */
            <ul data-testid="comment-list" className={listClass}>
              {comments.map((comment) => (
                <CommentRow
                  key={comment.id}
                  comment={comment}
                  report={
                    <ReportLink
                      objectType="COMMENT"
                      objectId={comment.id}
                      hidden={comment.authorUsername === user?.username}
                      className="ml-auto"
                    />
                  }
                />
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
