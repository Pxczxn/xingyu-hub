import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PenLine, Search } from "lucide-react";
import { articlesApi } from "@/api/articles/articles.api";
import type { MyArticleSummary, TrashItem } from "@/api/articles/articles.types";
import { ApiError } from "@/api/client";
import { momentsApi } from "@/api/moments/moments.api";
import { MY_MOMENTS_LIMIT, type MomentView } from "@/api/moments/moments.types";
import { TableFrame } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Button, buttonVariants } from "@/components/ui/button";
import { SubmitToGalaxyModal } from "@/features/galaxies/components/SubmitToGalaxyModal";
import { StudioContentSubTabs } from "@/features/studio/components/StudioSubTabs";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/relative-time";
import {
  CONTENT_TABS,
  type ContentTab,
  articleListTitle,
  articleStatusLabel,
  canTrash,
  countByStatus,
  filterByQuery,
  filterByTab,
  isDraft,
  isReviewing,
  splitTrash,
  trashItemTitle,
} from "../content-list";

/*
 * Content management (Phase 3G).
 *
 * 骨架迁移（批次 D）：SK3 控制台 · H 壳 / D 表 / R 齐
 * --------------------------------------------------
 *   SK3 + 无 `rail` ⇒ `SOLO.SK3`：单列、与内容列同宽同边，即 R=齐。
 *   H=壳：`WorkbenchShell` 不输出 heading（`WorkbenchShell.tsx:15-29`，被
 *        `studio-2n-routes.test.tsx` 反向钉住），所以页内必须恰好 1 个 `h1`；
 *        本页首块是量化带、视觉没有标题位，因此用 `sr-only`（A §7.2）。
 *   D=表：这一页的正文是**可比较的清单**（状态 / 更新时间 / 可执行的操作三列对齐），
 *        所以走 `TableFrame` 而不是逐项卡面 —— 这也是同一份数据与 `D=紧` 的
 *        我的投稿、`D=松` 的投稿详情区分开的地方（A §2 五条硬约束第 5 条）。
 *
 * WHY THIS PAGE EXISTS: the article editor shipped in Phase 1C (`/studio/content/:articleId`,
 * where `articleId === "new"` opens a blank document), but NO page in V2 linked to it.
 * A signed-in author literally could not start an article without typing the URL by hand.
 *
 * The Legacy equivalent is `xingyu-web/app/studio/content/page.tsx` (179 lines).
 *
 * Two things this page deliberately does NOT do, because the API cannot back them:
 *
 *  1. **No bulk actions.** There is no batch endpoint; every action is per-article.
 *  2. **No "delete forever".** `GET /me/trash` + `restore` exist but there is NO
 *     DELETE-from-trash endpoint, so the trash tab offers restore only. Rendering a
 *     "permanently delete" button would be a control that can only fail.
 *
 * 工具栏（搜索 + 筛选 + 新建）在量化带之下、表格之上：搜索只搜**当前标签页**内的
 * 标题（`filterByQuery`），回收站标签页下架搜索框 —— 它读的是另一个端点、另一种
 * 行结构，一个「静默什么也搜不到」的框比没有框更糟。
 *
 * 内容类型（2026-12-08，用户："文章和动态应该分开选择"）：页首一枚「文章 | 动态」
 * 类型切换（`?type=moment`），两种类型各走各的分支 —— 文章分支是有状态机的
 * （草稿/审核/回收站，tab + 回收站端点），动态分支是即时公开的（无状态，发布即
 * PUBLISHED），硬塞进同一套状态 Tab 就是撒谎。动态的回收站暂不在此恢复：回收站
 * 页只提供文章恢复，被回收的动态在那里以只读「其他类型」行可见（splitTrash）。
 */

type LoadPhase = "loading" | "error" | "ready";
type Tab = ContentTab;

function isTab(value: string | null): value is Tab {
  return CONTENT_TABS.some((tab) => tab.id === value);
}

function formatTimeCell(value: string): string {
  return formatRelativeTime(value) ?? value;
}

function StatusPill({ status }: { status: string | null | undefined }) {
  const upper = (status ?? "").trim().toUpperCase();
  const label = articleStatusLabel(status);
  const styleClass =
    upper === "PUBLISHED"
      ? "border-border-strong/40 bg-muted/70 text-foreground"
      : isReviewing(status)
        ? "border-accent/40 bg-accent/5 text-accent-strong"
        : "border-border bg-card text-muted-foreground";
  return (
    <span className={cn("inline-flex rounded-pill border px-2.5 py-0.5 text-caption", styleClass)}>
      {label}
    </span>
  );
}

export function ContentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab");
  // An unrecognised ?tab= falls back to "all" rather than rendering an empty
  // page — a bad URL should not look like "you have no articles".
  const tab: Tab = isTab(rawTab) ? rawTab : "all";
  // 内容类型：?type=moment 走动态分支；未知值当文章（不把拼错的参数显示成另一种类型）。
  const type: "article" | "moment" =
    searchParams.get("type") === "moment" ? "moment" : "article";

  const [phase, setPhase] = useState<LoadPhase>("loading");
  const [articles, setArticles] = useState<MyArticleSummary[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [trashPhase, setTrashPhase] = useState<LoadPhase>("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [galaxyTarget, setGalaxyTarget] = useState<{ id: string; title: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [query, setQuery] = useState("");
  const [moments, setMoments] = useState<MomentView[]>([]);
  const [momentsPhase, setMomentsPhase] = useState<LoadPhase>("loading");

  const loadArticles = useCallback(() => {
    setPhase("loading");
    articlesApi
      .listMine()
      .then((data) => {
        setArticles(data);
        setPhase("ready");
      })
      .catch(() => setPhase("error"));
  }, []);

  const loadTrash = useCallback(() => {
    setTrashPhase("loading");
    articlesApi
      .listTrash()
      .then((data) => {
        setTrash(data);
        setTrashPhase("ready");
      })
      .catch(() => setTrashPhase("error"));
  }, []);

  const loadMoments = useCallback(() => {
    setMomentsPhase("loading");
    momentsApi
      .listMine(MY_MOMENTS_LIMIT)
      .then((data) => {
        setMoments(data);
        setMomentsPhase("ready");
      })
      .catch(() => setMomentsPhase("error"));
  }, []);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  // 与回收站同一策略：切到动态分支才发请求，常见路径（只管文章）不多花一发。
  useEffect(() => {
    if (type === "moment" && momentsPhase === "loading") loadMoments();
  }, [type, momentsPhase, loadMoments]);

  /*
   * The trash tab is fed by a DIFFERENT endpoint (GET /me/trash -> TrashItem[]),
   * not by a status filter on the owner list. It is fetched lazily on first visit
   * so the common case (never opening the trash) costs one request fewer.
   */
  useEffect(() => {
    if (tab === "trash" && trashPhase === "loading") loadTrash();
  }, [tab, trashPhase, loadTrash]);

  /*
   * Two stacked filters, in this order: the tab narrows by status, the query then
   * narrows by title WITHIN it. Searching across tabs instead would contradict the
   * highlighted tab — the user would be told they are looking at 草稿 while staring
   * at a published piece.
   */
  const tabbed = useMemo(() => filterByTab(articles, tab), [articles, tab]);
  const visible = useMemo(() => filterByQuery(tabbed, query), [tabbed, query]);
  const counters = useMemo(() => countByStatus(articles), [articles]);
  /*
   * 动态搜索搜正文（动态没有标题）。计数带显示的是**全量**（total），列表才是
   * 过滤后的可见行——搜索 narrowed 计数就是把"我发过几条"说成"这一屏有几条"。
   */
  const visibleMoments = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return moments;
    return moments.filter((m) => m.body.toLowerCase().includes(keyword));
  }, [moments, query]);
  const { articles: trashArticles, others: trashOthers } = useMemo(
    () => splitTrash(trash),
    [trash],
  );

  /*
   * The search box is shown only when there is something it could search. It is
   * withheld on the trash tab (different endpoint, different row shape) and while
   * the owner list is loading, empty or failed. Keyed off `articles.length`, not
   * the tab's own count, so switching tabs does not make the box flicker in and out.
   */
  const showSearch = phase === "ready" && tab !== "trash" && articles.length > 0;
  const searching = query.trim().length > 0;

  async function moveToTrash(article: MyArticleSummary) {
    setBusyId(article.id);
    setActionError(null);
    try {
      await articlesApi.trash(article.id);
      // Re-fetch rather than mutating local state: the row leaves the owner list
      // AND the trash view must be current if the user switches tabs next.
      loadArticles();
      setTrashPhase("loading");
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.problem.detail : "移入回收站失败，请稍后重试。",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function restore(articleId: string) {
    setRestoring(true);
    setActionError(null);
    try {
      await articlesApi.restoreFromTrash(articleId);
      // Restoring moves the row back into the owner list, so both views reload.
      loadTrash();
      loadArticles();
    } catch (error) {
      setActionError(error instanceof ApiError ? error.problem.detail : "恢复失败，请稍后重试。");
    } finally {
      setRestoring(false);
    }
  }

  function selectTab(next: Tab) {
    setActionError(null);
    setSearchParams(next === "all" ? {} : { tab: next }, { replace: true });
  }

  async function moveMomentToTrash(moment: MomentView) {
    setBusyId(moment.id);
    setActionError(null);
    try {
      await momentsApi.trash(moment.id);
      // 与文章同一策略：重新拉取而不是本地裁剪，计数带保持诚实。
      loadMoments();
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.problem.detail : "移入回收站失败，请稍后重试。",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ── 卡片 1：页头 + 类型切换 + 量化带 ──────────────────────────── */}
      <section className="overflow-hidden rounded-card border border-border/70 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <h1 className="sr-only">内容管理</h1>
          <StudioContentSubTabs active={type === "moment" ? "moment" : "article"} />

          {type === "article" ? (
            <Link
              to="/studio/content/new"
              className={cn(buttonVariants({ size: "sm" }), "shrink-0 gap-1.5")}
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden />
              新建文章
            </Link>
          ) : (
            <Link to="/moments" className={cn(buttonVariants({ size: "sm" }), "shrink-0 gap-1.5")}>
              <PenLine className="h-3.5 w-3.5" aria-hidden />
              新建此刻
            </Link>
          )}
        </div>

        {type === "article" ? (
          <div data-testid="content-counters" className="border-t border-border/60">
            <ul aria-label="内容计数" className="grid grid-cols-3 gap-px bg-border/60">
              <Counter value={counters.published} label="已发布" />
              <Counter value={counters.draft} label="草稿" />
              <Counter value={counters.review} label="审核中" />
            </ul>
          </div>
        ) : (
          <div data-testid="content-counters" className="border-t border-border/60">
            <ul aria-label="此刻计数" className="grid grid-cols-1 gap-px bg-border/60">
              <Counter value={moments.length} label="已发布此刻" />
            </ul>
          </div>
        )}
      </section>

      {actionError ? (
        <div
          role="alert"
          className="rounded-control border border-border bg-card p-3 text-meta text-foreground"
        >
          {actionError}
        </div>
      ) : null}

      {type === "moment" ? (
        <MomentPanel
          phase={momentsPhase}
          total={moments.length}
          moments={visibleMoments}
          query={query}
          onQuery={setQuery}
          busyId={busyId}
          onTrash={moveMomentToTrash}
          onReload={loadMoments}
        />
      ) : (
        <section className="flex flex-col gap-4 rounded-card border border-border/70 bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="内容状态筛选" className="flex flex-wrap gap-1.5">
              {CONTENT_TABS.map((item) => {
                const count =
                  item.id === "all"
                    ? articles.length
                    : item.id === "published"
                      ? counters.published
                      : item.id === "drafts"
                        ? counters.draft
                        : item.id === "reviewing"
                          ? counters.review
                          : null;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "focus-ring inline-flex items-center gap-1.5 rounded-chip px-3 py-1.5 text-meta transition-colors",
                      active
                        ? "bg-primary font-medium text-primary-foreground"
                        : "border border-border bg-card text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    <span>{item.label}</span>
                    {count !== null && phase === "ready" ? (
                      <span
                        className={cn(
                          "text-caption tabular-nums",
                          active ? "text-primary-foreground/80" : "text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {showSearch ? (
              <div className="flex w-full min-w-0 items-center gap-2 sm:w-64">
                <label className="relative block w-full min-w-0">
                  <span className="sr-only">搜索文章</span>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索标题"
                    className="focus-ring h-9 w-full rounded-control border border-input bg-surface-sunken/60 pl-9 pr-3 text-meta text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-accent focus-visible:bg-card"
                  />
                </label>
                {searching ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="focus-ring shrink-0 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                  >
                    清除搜索
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {tab === "trash" ? (
            <TrashPanel
              phase={trashPhase}
              articles={trashArticles}
              others={trashOthers}
              restoring={restoring}
              onRestore={restore}
              onReload={loadTrash}
            />
          ) : phase === "loading" ? (
            <PageState kind="loading" className="border-0 bg-transparent py-12" />
          ) : phase === "error" ? (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <PageState
                kind="error"
                title="无法加载内容"
                description="请确认登录状态后重试。"
                className="border-0 bg-transparent p-0"
              />
              <Button variant="outline" size="sm" onClick={loadArticles}>
                重新加载
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-meta font-medium text-foreground">
                {searching && tabbed.length > 0 ? "没有匹配的文章" : emptyTitle(tab)}
              </p>
              <p className="mt-1 text-caption text-muted-foreground">
                {searching && tabbed.length > 0
                  ? "换个关键词试试，或清空搜索查看全部内容。"
                  : emptyHint(tab)}
              </p>
            </div>
          ) : (
            <TableFrame caption="内容列表">
              <thead>
                <tr>
                  <th scope="col" className="min-w-48">
                    标题
                  </th>
                  <th scope="col" className="w-[1%] whitespace-nowrap">
                    状态
                  </th>
                  <th scope="col" className="w-[1%] whitespace-nowrap">
                    更新时间
                  </th>
                  <th scope="col" className="w-[1%] whitespace-nowrap">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody data-testid="content-rows">
                {visible.map((article) => (
                  <tr key={article.id} className="hover:bg-surface-sunken/60">
                    <td className="min-w-48">
                      <Link
                        to={`/studio/content/${encodeURIComponent(article.id)}`}
                        className="focus-ring rounded-sm text-meta font-medium text-foreground hover:text-accent-strong"
                      >
                        {articleListTitle(article)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">
                      <StatusPill status={article.status} />
                    </td>
                    <td className="whitespace-nowrap text-meta tabular-nums text-muted-foreground">
                      {formatTimeCell(article.updatedAt)}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center justify-end gap-3">
                        {/*
                          2026-12-11 content plan: a draft's next step is to keep
                          writing, not generic "编辑". The destructive action is
                          muted at rest and only turns red on hover/focus, so it
                          stops competing with the primary action in a calm,
                          mostly-grey table.
                        */}
                        <Link
                          to={`/studio/content/${encodeURIComponent(article.id)}`}
                          className="focus-ring rounded-sm text-meta font-medium text-accent-strong hover:underline"
                        >
                          {isDraft(article.status) ? "继续写" : "编辑"}
                        </Link>
                        <Link
                          to={`/studio/content/${encodeURIComponent(article.id)}/versions`}
                          className="focus-ring rounded-sm text-meta text-muted-foreground hover:text-accent-strong hover:underline"
                        >
                          版本历史
                        </Link>
                        {article.status?.toUpperCase() === "PUBLISHED" ? (
                          <button
                            type="button"
                            onClick={() =>
                              setGalaxyTarget({
                                id: article.id,
                                title: article.title || "未命名文章",
                              })
                            }
                            className="focus-ring rounded-sm text-meta text-muted-foreground hover:text-accent-strong hover:underline"
                          >
                            推荐到星系
                          </button>
                        ) : null}
                        {canTrash(article) ? (
                          <button
                            type="button"
                            disabled={busyId === article.id}
                            onClick={() => void moveToTrash(article)}
                            className="focus-ring rounded-sm text-meta text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                          >
                            {busyId === article.id ? "移入中…" : "移入回收站"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableFrame>
          )}
        </section>
      )}
      <SubmitToGalaxyModal
        open={Boolean(galaxyTarget)}
        onOpenChange={(open) => {
          if (!open) setGalaxyTarget(null);
        }}
        objectType="ARTICLE"
        objectId={galaxyTarget?.id ?? ""}
        objectTitle={galaxyTarget?.title}
      />
    </div>
  );
}

function Counter({ value, label }: { value: number; label: string }) {
  return (
    <li className="bg-card px-5 py-3.5">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-1 text-h2 font-semibold tabular-nums text-primary">{value}</p>
    </li>
  );
}

/*
 * 动态分支（2026-12-08）：发布即公开（POST /moments 直接置 PUBLISHED），没有
 * 草稿/审核状态机 —— 状态 Tab 在这里会撒谎，所以这条分支没有状态行。计数带
 * 单格（total 是全量事实）；搜索搜正文；操作 = 查看 + 移入回收站。
 *
 * 回收站承诺要说清楚：被回收的动态会出现在回收站页的只读「其他类型」区
 * （splitTrash），那里只提供文章恢复 —— 面板里这句话是提前把边界说破，而不是
 * 事后让用户在回收站里发现按钮不存在。
 */
function MomentPanel({
  phase,
  total,
  moments,
  query,
  onQuery,
  busyId,
  onTrash,
  onReload,
}: {
  phase: LoadPhase;
  /** 全量条数——计数带的事实，不受搜索影响。 */
  total: number;
  /** 搜索过滤后的可见行。 */
  moments: MomentView[];
  query: string;
  onQuery: (next: string) => void;
  busyId: string | null;
  onTrash: (moment: MomentView) => void;
  onReload: () => void;
}) {
  if (phase === "loading") {
    return <PageState kind="loading" className="border-0 bg-transparent py-12" />;
  }
  if (phase === "error") {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <PageState
          kind="error"
          title="无法加载此刻"
          description="请确认登录状态后重试。"
          className="border-0 bg-transparent p-0"
        />
        <Button variant="outline" size="sm" onClick={onReload}>
          重新加载
        </Button>
      </div>
    );
  }

  const searching = query.trim().length > 0;

  return (
    <section className="flex flex-col gap-4 rounded-card border border-border/70 bg-card p-5 sm:p-6">
      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-64">
            <label className="relative block w-full min-w-0">
              <span className="sr-only">搜索此刻</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(event) => onQuery(event.target.value)}
                placeholder="搜索正文"
                className="focus-ring h-9 w-full rounded-control border border-input bg-surface-sunken/60 pl-9 pr-3 text-meta text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-accent focus-visible:bg-card"
              />
            </label>
            {searching ? (
              <button
                type="button"
                onClick={() => onQuery("")}
                className="focus-ring shrink-0 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
              >
                清除搜索
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {moments.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-meta font-medium text-foreground">
            {searching && total > 0 ? "没有匹配的此刻" : "还没有此刻"}
          </p>
          <p className="mt-1 text-caption text-muted-foreground">
            {searching && total > 0
              ? "换个关键词试试，或清空搜索查看全部此刻。"
              : "点「新建此刻」去发布第一条。"}
          </p>
        </div>
      ) : (
        <TableFrame caption="此刻列表">
        <thead>
          <tr>
            <th scope="col" className="min-w-48">
              内容
            </th>
            <th scope="col" className="w-[1%] whitespace-nowrap">
              发布时间
            </th>
            <th scope="col" className="w-[1%] whitespace-nowrap">
              操作
            </th>
          </tr>
        </thead>
        <tbody data-testid="content-rows">
          {moments.map((moment) => (
            <tr key={moment.id} className="hover:bg-surface-sunken/60">
              <td className="min-w-48">
                <Link
                  to={`/moments/${encodeURIComponent(moment.id)}`}
                  className="focus-ring rounded-sm text-meta font-medium text-foreground hover:text-accent-strong"
                >
                  <span className="block truncate">
                    {moment.body?.trim() || "（无内容）"}
                  </span>
                </Link>
              </td>
              <td className="whitespace-nowrap text-meta tabular-nums text-muted-foreground">
                {formatTimeCell(moment.createdAt)}
              </td>
              <td className="whitespace-nowrap">
                <div className="flex items-center justify-end gap-3">
                  <Link
                    to={`/moments/${encodeURIComponent(moment.id)}`}
                    className="focus-ring rounded-sm text-meta text-accent-strong hover:underline"
                  >
                    查看
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === moment.id}
                    onClick={() => onTrash(moment)}
                    className="focus-ring rounded-sm text-meta text-destructive transition-opacity hover:opacity-80 disabled:opacity-50"
                  >
                    {busyId === moment.id ? "移入中…" : "移入回收站"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </TableFrame>
      )}
    </section>
  );
}

function TrashPanel({
  phase,
  articles,
  others,
  restoring,
  onRestore,
  onReload,
}: {
  phase: LoadPhase;
  articles: TrashItem[];
  others: TrashItem[];
  restoring: boolean;
  onRestore: (articleId: string) => void;
  onReload: () => void;
}) {
  if (phase === "loading") {
    return <PageState kind="loading" className="border-0 bg-transparent py-12" />;
  }
  if (phase === "error") {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <PageState
          kind="error"
          title="无法加载回收站"
          description="请稍后重试。"
          className="border-0 bg-transparent p-0"
        />
        <Button variant="outline" size="sm" onClick={onReload}>
          重新加载
        </Button>
      </div>
    );
  }
  if (articles.length === 0 && others.length === 0) {
    return (
      <PageState
        kind="empty"
        title="回收站是空的"
        description="移入回收站的文章会出现在这里，可以恢复。"
        className="border-0 bg-transparent py-12"
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <TableFrame caption="回收站">
        <thead>
          <tr>
            <th scope="col">标题</th>
            <th scope="col" className="w-[1%] whitespace-nowrap">
              移入时间
            </th>
            <th scope="col" className="w-[1%] whitespace-nowrap">
              操作
            </th>
          </tr>
        </thead>
        <tbody data-testid="trash-rows">
          {articles.map((item) => (
            <tr key={item.objectId} className="hover:bg-surface-sunken/60">
              <td className="text-meta font-medium text-foreground">{trashItemTitle(item)}</td>
              <td className="whitespace-nowrap text-meta tabular-nums text-muted-foreground">
                {formatTimeCell(item.trashedAt)}
              </td>
              <td className="whitespace-nowrap">
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => onRestore(item.objectId)}
                    className="focus-ring rounded-sm text-meta text-accent-strong hover:underline disabled:opacity-50"
                  >
                    {restoring ? "恢复中…" : "恢复"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </TableFrame>

      {others.length > 0 ? (
        // Non-article rows are surfaced read-only rather than hidden: the shared
        // trash table can hold other object kinds, and silently dropping them
        // would misrepresent the user's data.
        <div
          className="rounded-card border border-border/70 bg-card p-4"
          data-testid="trash-others"
        >
          <p className="text-meta font-medium text-foreground">其他类型的已删除内容</p>
          <ul className="mt-2 grid gap-1">
            {others.map((item) => (
              <li
                key={`${item.objectType}:${item.objectId}`}
                className="text-caption text-muted-foreground"
              >
                {`${item.objectType} · ${trashItemTitle(item)}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function emptyTitle(tab: Tab): string {
  switch (tab) {
    case "published":
      return "还没有已发布的文章";
    case "drafts":
      return "没有草稿";
    case "reviewing":
      return "没有审核中的文章";
    default:
      return "还没有文章";
  }
}

function emptyHint(tab: Tab): string {
  switch (tab) {
    case "published":
      return "文章通过审核发布后会出现在这里。";
    case "drafts":
      return "点「新建文章」开始写第一篇。";
    case "reviewing":
      return "提交审核的稿件会出现在这里。";
    default:
      return "点「新建文章」开始写第一篇。";
  }
}
