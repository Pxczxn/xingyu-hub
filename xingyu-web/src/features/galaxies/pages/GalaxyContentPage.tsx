import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/client";
import { articlesApi } from "@/api/articles/articles.api";
import type { MyArticleSummary } from "@/api/articles/articles.types";
import { seriesApi } from "@/api/series/series.api";
import type { SeriesSummary } from "@/api/series/series.types";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxyContent, GalaxyContentSubmission } from "@/api/galaxies/galaxies.types";
import { contentHref } from "@/components/shared/ContentCard";
import { ArchetypeFrame } from "@/components/layout";
import { PageSection } from "@/components/shared/PageSection";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ContentVisual } from "@/components/visual/ContentVisual";
import { formatRelativeTime } from "@/lib/relative-time";
import { staggerDelay } from "@/lib/stagger";
import {
  GALAXY_CONTENT_FILTERS,
  type GalaxyContentFilter,
  galaxyContentTypeLabel,
} from "../galaxy-labels";
import { GalaxyShell, isGalaxyManager } from "../GalaxyShell";

type LoadState =
  { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: GalaxyContent[] };

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

/**
 * Galaxy content feed (Phase 2H).
 *
 * Backend: `GET /api/v1/galaxies/{slug}/content?limit=N`, default 20. Each row
 * carries an `objectType` + `objectId` pair, never a resolved path — the link is
 * derived through the shared `contentHref`, so an unmapped type degrades to
 * /discover instead of emitting a dead URL.
 *
 * Sorting is client-side: pinned first, then the order the backend returned.
 */
export function GalaxyContentPage() {
  const [contributeOpen, setContributeOpen] = useState(false);

  return (
    <GalaxyShell activeTab="content">
      {(galaxy, { refresh }) => (
        <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
          <GalaxyContentFeed
            slug={galaxy.slug}
            canContribute={galaxy.joined === true}
            canManage={isGalaxyManager(galaxy.myRole)}
            onOpenContribute={() => setContributeOpen(true)}
            onContentChanged={refresh}
          />
          {galaxy.joined === true ? (
            <GalaxyContributionSection
              slug={galaxy.slug}
              open={contributeOpen}
              onOpenChange={setContributeOpen}
            />
          ) : null}
        </ArchetypeFrame>
      )}
    </GalaxyShell>
  );
}

const CONTENT_LIMIT = 30;

function GalaxyContentFeed({
  slug,
  canContribute,
  canManage,
  onOpenContribute,
  onContentChanged,
}: {
  slug: string;
  canContribute: boolean;
  canManage: boolean;
  onOpenContribute: () => void;
  onContentChanged: () => void;
}) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [filter, setFilter] = useState<GalaxyContentFilter>(null);
  const [removingItem, setRemovingItem] = useState<GalaxyContent | null>(null);
  const [actionPendingId, setActionPendingId] = useState<string | null>(null);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run `active` guard. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    galaxiesApi
      .listContent(slug, CONTENT_LIMIT)
      .then((items) => {
        if (active) setState({ kind: "ready", items });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({ kind: isNotFound(err) ? "ready" : "error", items: [] } as LoadState);
      });
    return () => {
      active = false;
    };
  }, [slug, reloadKey]);

  const rawItems = state.kind === "ready" ? state.items : [];

  const visible = useMemo(() => {
    const rows = rawItems.filter((item) => {
      if (pinnedOnly && !item.pinned) return false;
      if (filter && item.objectType.toUpperCase() !== filter) return false;
      return true;
    });
    return rows.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [rawItems, pinnedOnly, filter]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" title="内容加载失败" description="请稍后重试。" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }

  const pinnedCount = rawItems.filter((item) => item.pinned).length;

  async function handleTogglePin(item: GalaxyContent) {
    setActionPendingId(item.id);
    try {
      await galaxiesApi.setContentPinned(slug, item.id, !item.pinned);
      setState((prev) =>
        prev.kind === "ready"
          ? {
              kind: "ready",
              items: prev.items.map((row) =>
                row.id === item.id ? { ...row, pinned: !item.pinned } : row,
              ),
            }
          : prev,
      );
    } finally {
      setActionPendingId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!removingItem) return;
    setActionPendingId(removingItem.id);
    try {
      await galaxiesApi.removeContent(slug, removingItem.id);
      setState((prev) =>
        prev.kind === "ready"
          ? { ...prev, items: prev.items.filter((row) => row.id !== removingItem.id) }
          : prev,
      );
      setRemovingItem(null);
      onContentChanged();
    } finally {
      setActionPendingId(null);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="galaxy-content-heading" className="section-heading">
              关联内容
            </h2>
            <p className="text-meta tabular-nums text-muted-foreground">
              共 {rawItems.length} 条 · 置顶 {pinnedCount} 条
            </p>
          </div>
          {canContribute ? (
            <Button type="button" size="sm" onClick={onOpenContribute}>
              推荐我的作品
            </Button>
          ) : null}
        </div>

        {rawItems.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {GALAXY_CONTENT_FILTERS.map((option) => (
              <Button
                key={option.label}
                variant={filter === option.value ? "default" : "outline"}
                size="sm"
                className="rounded-full"
                onClick={() => setFilter(option.value)}
              >
                {option.label}
              </Button>
            ))}
            <Button
              variant={pinnedOnly ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              aria-pressed={pinnedOnly}
              onClick={() => setPinnedOnly((value) => !value)}
            >
              仅看置顶
            </Button>
          </div>
        ) : null}
      </div>

      {rawItems.length === 0 ? (
        <PageState kind="empty" title="暂无内容" description="暂无关联内容。" />
      ) : visible.length === 0 ? (
        <PageState
          kind="empty"
          title="暂无匹配内容"
          description="当前筛选条件下没有可展示的内容。"
        />
      ) : (
        /*
          `key` carries BOTH controls, because to the reader the type chips
          and 仅看置顶 are one filter: a key that tracked only one of them
          would replay for half the switches and not the other half. A new
          key unmounts the list, so the rows animate in for the filter just
          applied — same mechanism as MyEventsPage, same reason (a filter
          that swaps content with no motion reads as a filter that did
          nothing). Delays are inline because `animate-rise-in` is the
          `animation` shorthand and resets `animation-delay` (stagger.ts).
        */
        <ul key={`filter=${filter ?? "all"}&pinned=${pinnedOnly}`} className="grid gap-[var(--density-grid-gap)]">
          {visible.map((item, index) => (
            <li
              key={item.id}
              className="animate-rise-in"
              style={{ animationDelay: staggerDelay(index) }}
            >
              <div className="group flex gap-4 rounded-card border border-border/70 bg-card p-[var(--density-card-pad)] transition-colors hover:border-border">
                {item.cover ? (
                  <img
                    src={item.cover}
                    alt=""
                    aria-hidden
                    className="h-16 w-24 shrink-0 rounded-md border border-border/50 object-cover"
                  />
                ) : (
                  <ContentVisual
                    stableKey={`${slug}:${item.id}`}
                    objectType={item.objectType}
                    variant="compact"
                    className="h-16 w-24 shrink-0 rounded-md border border-border/50 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
                    <span>{galaxyContentTypeLabel(item.objectType)}</span>
                    {item.authorName ? <span>{item.authorName}</span> : null}
                    {formatRelativeTime(item.updatedAt) ? (
                      <span>{formatRelativeTime(item.updatedAt)}</span>
                    ) : null}
                    {item.pinned ? (
                      <span className="rounded-full bg-accent/10 px-2 py-0.5 text-caption text-accent-strong">
                        置顶
                      </span>
                    ) : null}
                  </div>
                  <Link
                    to={contentHref({ id: item.objectId, objectType: item.objectType })}
                    className="focus-ring block truncate rounded-sm text-card font-semibold text-primary transition-colors hover:text-accent-strong"
                  >
                    {item.title}
                  </Link>
                  {item.summary ? (
                    <p className="mt-1 line-clamp-2 text-meta leading-5 text-muted-foreground">
                      {item.summary}
                    </p>
                  ) : null}
                </div>
                {canManage ? (
                  <div className="flex shrink-0 items-center gap-2 self-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={actionPendingId === item.id}
                      onClick={() => void handleTogglePin(item)}
                    >
                      {item.pinned ? "取消置顶" : "置顶"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={actionPendingId === item.id}
                      onClick={() => setRemovingItem(item)}
                    >
                      移出
                    </Button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={removingItem !== null} onOpenChange={(open) => !open && setRemovingItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>移出星系内容</DialogTitle>
            <DialogDescription>
              确定要将《{removingItem?.title}》从当前星系移出吗？移出不会删除原作品。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRemovingItem(null)}
              disabled={actionPendingId !== null}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmRemove()}
              disabled={actionPendingId !== null}
            >
              {actionPendingId !== null ? "移出中…" : "确认移出"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* -------------------------------------------------------------------------
 * 内容推荐（Galaxy Content Contribution，V054）
 *
 * 成员把自己的作品推荐进星系，管理员审核通过后由后端写入 galaxy_content，
 * 于是它会出现在上面的「关联内容」里 —— 提交者不需要学第二套发布流程。
 *
 * 前端不复制后端的资格判断（是否成员、作品是否公开、是否已上架）：这些规则
 * 只在服务端成立，前端复制一份就会与业务契约漂移。这里只做一次粗筛（草稿
 * 没有发布版本，必然被拒），真正的判定交给后端，失败时原样展示它给的原因。
 * ---------------------------------------------------------------------- */

const SUBMISSION_STATUS_LABEL: Record<string, string> = {
  PENDING: "待审核",
  APPROVED: "已上架",
  REJECTED: "未通过",
};

const SUBMISSION_STATUS_CLASS: Record<string, string> = {
  PENDING: "bg-amber-500/10 text-amber-700",
  APPROVED: "bg-emerald-500/10 text-emerald-700",
  REJECTED: "bg-destructive/10 text-destructive",
};

function GalaxyContributionSection({
  slug,
  open,
  onOpenChange,
}: {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [submissions, setSubmissions] = useState<GalaxyContentSubmission[]>([]);
  const [objectType, setObjectType] = useState<"ARTICLE" | "SERIES">("ARTICLE");
  /* null 表示"还没加载过"：打开表单时才拉取，避免每次进内容页都多一个请求。 */
  const [articles, setArticles] = useState<MyArticleSummary[] | null>(null);
  const [seriesList, setSeriesList] = useState<SeriesSummary[] | null>(null);
  const [selectedWorkId, setSelectedWorkId] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    galaxiesApi
      .listMySubmissions(slug)
      .then((rows) => {
        if (active) setSubmissions(rows);
      })
      .catch(() => {
        /* 推荐记录读失败不阻塞内容浏览：内容区是主任务，这里只是补充信息。 */
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setFeedback(null);
    if (objectType === "ARTICLE" && articles === null) {
      articlesApi
        .listMine()
        .then((list) => {
          if (active) setArticles(list.filter((item) => item.status === "PUBLISHED"));
        })
        .catch(() => {
          if (active) {
            setArticles([]);
            setFeedback({ kind: "error", text: "作品列表加载失败，请稍后重试。" });
          }
        });
    } else if (objectType === "SERIES" && seriesList === null) {
      seriesApi
        .listMine()
        .then((list) => {
          if (active) setSeriesList(list.filter((item) => item.status === "ACTIVE"));
        })
        .catch(() => {
          if (active) {
            setSeriesList([]);
            setFeedback({ kind: "error", text: "星册列表加载失败，请稍后重试。" });
          }
        });
    }
    return () => {
      active = false;
    };
  }, [open, objectType, articles, seriesList]);

  async function handleSubmit() {
    if (!selectedWorkId) {
      setFeedback({ kind: "error", text: "请选择要推荐的作品。" });
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await galaxiesApi.submitContent(slug, {
        objectType,
        objectId: selectedWorkId,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setFeedback({ kind: "ok", text: "已提交，等待星系管理员审核。" });
      onOpenChange(false);
      setSelectedWorkId("");
      setNote("");
      setArticles(null);
      setSeriesList(null);
      const rows = await galaxiesApi.listMySubmissions(slug);
      setSubmissions(rows);
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error && err.message ? err.message : "提交失败，请稍后重试。",
      });
    } finally {
      setPending(false);
    }
  }

  const currentItems =
    objectType === "ARTICLE"
      ? articles?.map((item) => ({ id: item.id, title: item.title ?? "未命名文章" })) ?? null
      : seriesList?.map((item) => ({ id: item.id, title: item.title || "未命名星册" })) ?? null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>推荐我的作品</DialogTitle>
            <DialogDescription>
              仅可推荐已公开发布的文章或星册；管理员审核通过后会出现在关联内容中。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={objectType === "ARTICLE" ? "default" : "outline"}
                className="rounded-full"
                onClick={() => {
                  setObjectType("ARTICLE");
                  setSelectedWorkId("");
                }}
              >
                文章
              </Button>
              <Button
                type="button"
                size="sm"
                variant={objectType === "SERIES" ? "default" : "outline"}
                className="rounded-full"
                onClick={() => {
                  setObjectType("SERIES");
                  setSelectedWorkId("");
                }}
              >
                星册
              </Button>
            </div>

            <label className="block text-meta font-semibold" htmlFor="galaxy-contribute-article">
              选择{objectType === "ARTICLE" ? "文章" : "星册"}
            </label>
            {currentItems === null ? (
              <p className="text-sm text-muted-foreground">正在加载你的作品…</p>
            ) : currentItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {objectType === "ARTICLE"
                  ? "没有可推荐的文章，请先公开发布文章。"
                  : "没有可推荐的星册，请先公开星册。"}
              </p>
            ) : (
              <Select value={selectedWorkId} onValueChange={setSelectedWorkId}>
                <SelectTrigger id="galaxy-contribute-article" aria-label="选择作品">
                  <SelectValue placeholder="请选择一篇作品" />
                </SelectTrigger>
                <SelectContent>
                  {currentItems.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <label className="block text-meta font-semibold" htmlFor="galaxy-contribute-note">
              推荐语（可选）
            </label>
            <Textarea
              id="galaxy-contribute-note"
              value={note}
              maxLength={200}
              rows={2}
              placeholder="一句话说明它为什么适合这个星系"
              onChange={(event) => setNote(event.target.value)}
            />

            {feedback && feedback.kind === "error" ? (
              <p role="alert" className="text-sm text-destructive">
                {feedback.text}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                setSelectedWorkId("");
                setNote("");
              }}
              disabled={pending}
            >
              取消
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={pending || !selectedWorkId}>
              {pending ? "提交中…" : "提交推荐"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {feedback && feedback.kind === "ok" ? (
        <p role="status" className="text-sm text-emerald-700">
          {feedback.text}
        </p>
      ) : null}

      {submissions.length > 0 ? (
        <PageSection id="galaxy-contribute" title="我的推荐">
          <ul className="divide-y divide-border rounded-card border border-border/70 bg-card">
            {submissions.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {/* title 来自活文档：作品下架后为 null，此时不沿用旧标题。 */}
                  <span className={item.title ? "text-sm font-medium" : "text-sm text-muted-foreground"}>
                    {item.title ?? "内容不可用"}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      SUBMISSION_STATUS_CLASS[item.status] ?? "bg-muted text-muted-foreground"
                    }`}
                  >
                    {SUBMISSION_STATUS_LABEL[item.status] ?? item.status}
                  </span>
                  {item.status === "REJECTED" && item.rejectReason ? (
                    <span className="text-xs text-muted-foreground">{item.rejectReason}</span>
                  ) : null}
                </div>
                {formatRelativeTime(item.createdAt) ? (
                  <span className="text-caption tabular-nums text-muted-foreground">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </PageSection>
      ) : null}
    </>
  );
}
