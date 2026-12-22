import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquare, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { momentsApi } from "@/api/moments/moments.api";
import { type MomentView, momentAuthorLabel } from "@/api/moments/moments.types";
import { ApiError } from "@/api/client";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { ArticleInteractions } from "@/features/article/components/ArticleInteractions";
import { CommentSection } from "@/features/article/components/CommentSection";
import { renderLinkifiedText } from "@/lib/linkify";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";

type PanelState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "unavailable" }
  | { kind: "ready"; moment: MomentView };

/*
 * 右栏阅读面板（2026-12-08，用户："左边就是目前的 右边就是单独显示星友点击的
 * 动态，然后下面是评论"）。
 *
 * 动态的阅读方式从「整页跳转到 /moments/:id」改为「feed 内就地展开」：点击左列
 * 某一条，右栏加载这条动态的全文、互动（ArticleInteractions）与评论
 * （CommentSection）。深链 /moments/:id 仍由 MomentDetailPage 承担——那页有
 * 所有者的编辑/删除流程，右栏保持只读，需要编辑时走「完整页」链接过去。
 */
export function MomentDetailPanel({
  momentId,
  onMomentPatch,
  onClose,
}: {
  momentId: string | null;
  onMomentPatch?: (
    momentId: string,
    patch: { likeCount?: number; liked?: boolean; commentCount?: number },
  ) => void;
  onClose?: () => void;
}) {
  const [state, setState] = useState<PanelState | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [liveCommentCount, setLiveCommentCount] = useState<number | null>(null);
  const generationRef = useRef(0);

  useEffect(() => {
    setComposerOpen(false);
    setLiveCommentCount(null);
    generationRef.current += 1;
    const generation = generationRef.current;
    if (!momentId) {
      setState(null);
      return;
    }
    setState({ kind: "loading" });
    momentsApi
      .getById(momentId)
      .then((moment) => {
        if (generation !== generationRef.current) return;
        setState({ kind: "ready", moment });
      })
      .catch((err: unknown) => {
        if (generation !== generationRef.current) return;
        setState({
          kind:
            err instanceof ApiError &&
            (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
              ? "unavailable"
              : "error",
        });
      });
    return () => {
      generationRef.current += 1;
    };
  }, [momentId, reloadKey]);

  if (!momentId || state === null) {
    return (
      <div className="rounded-card border border-dashed border-border/70 bg-surface-sunken/40 px-5 py-10 text-center">
        <p className="text-meta text-muted-foreground">从左侧选择一条此刻，在这里阅读全文与评论。</p>
      </div>
    );
  }

  if (state.kind === "loading") {
    return (
      <div className="rounded-card border border-border/70 bg-card p-5">
        <PageState kind="loading" />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="rounded-card border border-border/70 bg-card p-5 text-center">
        <PageState kind="error" />
        <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
          重新加载
        </Button>
      </div>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <div className="rounded-card border border-border/70 bg-card p-5">
        <PageState kind="empty" title="此刻不存在或已不可访问" />
      </div>
    );
  }

  const { moment } = state;

  return (
    <article className="rounded-card border border-border bg-card p-6 shadow-card">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-meta font-semibold text-foreground-soft ring-1 ring-border/70"
          >
            {momentAuthorLabel(moment).slice(0, 1).toUpperCase()}
          </span>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-foreground">
            {moment.authorUsername ? (
              <Link
                to={`/u/${moment.authorUsername}`}
                className="focus-ring rounded-sm font-medium text-foreground-soft transition-colors hover:text-accent-strong"
              >
                {momentAuthorLabel(moment)}
              </Link>
            ) : (
              <span className="font-medium text-foreground-soft">{momentAuthorLabel(moment)}</span>
            )}
            <span aria-hidden>·</span>
            <time dateTime={moment.createdAt} title={formatDateTime(moment.createdAt) ?? undefined}>
              {formatRelativeTime(moment.createdAt) ?? moment.createdAt}
            </time>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            to={`/moments/${moment.id}`}
            className="focus-ring shrink-0 rounded-full border border-border px-2.5 py-0.5 text-caption text-foreground-soft transition-colors hover:border-accent-line hover:text-accent-strong"
            title="在完整页打开（可编辑、删除自己的此刻）"
          >
            完整页
          </Link>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭详情"
              className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground lg:hidden"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </header>

      <p
        data-moment-body
        className="mt-4 whitespace-pre-wrap break-words text-body leading-7 text-foreground"
      >
        {renderLinkifiedText(moment.body)}
      </p>

      <div className="mt-5 border-t border-border/60 pt-4">
        <ArticleInteractions
          objectType="MOMENT"
          objectId={moment.id}
          compact
          onLikeChange={(liked, count) => onMomentPatch?.(moment.id, { liked, likeCount: count })}
          afterLikeSlot={
            <button
              type="button"
              aria-expanded={composerOpen}
              aria-label="评论"
              title="评论"
              onClick={() => setComposerOpen((open) => !open)}
              className={cn(
                "focus-ring inline-flex h-9 min-w-[3.75rem] items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors",
                composerOpen
                  ? "border-border-strong bg-surface-sunken text-foreground"
                  : "border-input bg-card text-foreground hover:bg-surface-sunken",
              )}
            >
              <MessageSquare className="h-4 w-4" aria-hidden />
              <span className="tabular-nums">
                {liveCommentCount ?? moment.commentCount ?? 0}
              </span>
            </button>
          }
        />
      </div>

      <div className="mt-5 border-t border-border/60 pt-4 [&_textarea]:rounded-lg [&_textarea]:bg-surface-sunken/40 [&_textarea]:focus:bg-card">
        <CommentSection
          objectType="MOMENT"
          objectId={moment.id}
          variant="rail"
          showComposer={composerOpen}
          hideHeader
          onCountChange={(count) => {
            setLiveCommentCount(count);
            onMomentPatch?.(moment.id, { commentCount: count });
          }}
        />
      </div>
    </article>
  );
}
