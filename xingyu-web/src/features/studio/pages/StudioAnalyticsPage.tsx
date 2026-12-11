import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Heart } from "lucide-react";
import { meInsightsApi } from "@/api/moments/moments.api";
import type { InsightsView } from "@/api/moments/moments.types";
import { articlesApi } from "@/api/articles/articles.api";
import type { MyArticleSummary } from "@/api/articles/articles.types";
import { usersApi } from "@/api/users/users.api";
import type { SpaceWorkItem } from "@/api/users/users.types";
import { TableFrame } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth.store";
import { articleStatusLabel } from "@/features/studio/content-list";
import { formatRelativeTime } from "@/lib/relative-time";

/*
 * /studio/analytics — 创作数据分析 (Phase 2L; 骨架迁移 SK3 · 壳/表/齐)
 *
 * ARCHETYPE: SK3 控制台 (A §1). Anatomy is exactly two blocks —
 *   1) 量化带: the six counters, side by side, one surface;
 *   2) 结构化主区: a comparable table (D = 表), the draft status breakdown.
 * H is 壳: the studio workbench owns the area chrome, so this page renders NO
 * visible page title and the band IS the first block.
 * R is 齐: no rail — every block is the full width of the content column, which
 * is what `ArchetypeFrame skeleton="SK3"` gives when no `rail` is passed.
 *
 * ⚠️ WHY THE `<h1>` IS STILL THERE BUT `sr-only`
 * `WorkbenchShell` renders the 200px rail + `<Outlet />` and NOTHING else — it
 * deliberately carries no heading (`WorkbenchShell.tsx:15-29`, pinned by a
 * `studio-2n-routes.test.tsx` counter-assertion). So "the shell already has a
 * header" is false here: dropping the `<h1>` outright would leave the page with
 * zero headings, break A §5 判定 5 (每页恰有 1 个 h1), and break
 * `router/studio-2l-routes.test.tsx:100`, which resolves this route by
 * `findByRole("heading", { name: "创作数据分析" })`. Keeping it visually hidden
 * satisfies both: no competing 大标题 on screen, one heading for assistive tech.
 * The breadcrumb went away for the same reason — `StudioNav` already marks
 * 数据分析 as the active destination, so the crumb only delayed the band.
 *
 * DATA: `meInsightsApi.get()` (`GET /api/v1/me/insights`), the same endpoint
 * /me/moments consumes. NO new API, no changed request, no changed state machine.
 *
 * ⚠️ Legacy's page was a 42-line stub: it painted `"—"` for every card whenever
 * the request failed AND whenever it succeeded-but-was-slow, because the only
 * states it modelled were "insights" and "not insights yet". So a failed load
 * was visually identical to a loading one — the user could not tell "0" from
 * "we could not find out". This page separates the three states explicitly:
 * loading / failed / loaded. On failure it says the numbers could not be read
 * rather than showing dashes that look like real zeros.
 *
 * ⚠️ `InsightsView` has SIX counters. Legacy only showed three (articleCount,
 * likeCount, commentCount). The band surfaces all six rather than silently
 * dropping followerCount / followingCount / draftCount, which the API returns.
 */

type InsightsState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; insights: InsightsView };

/*
 * The 量化带, in the order an author actually looks at these numbers.
 * Keys are `keyof InsightsView`, so adding/renaming an API field is a type error
 * here instead of a silently missing cell.
 */
const METRICS: ReadonlyArray<{ key: keyof InsightsView; label: string; unit?: string }> = [
  { key: "articleCount", label: "已发布文章", unit: "篇" },
  // 口径注记（Final Fix DI-2）：insights.draftCount 按 article.status 统计，
  // 包含回收站中 status 仍为 DRAFT 的稿件；下方「稿件状态」表基于 /me/articles
  // （不含回收站）。两个数字都真实，标签标明口径避免同页误读。
  { key: "draftCount", label: "草稿（含回收站）", unit: "篇" },
  { key: "likeCount", label: "获得喜欢" },
  { key: "commentCount", label: "收到评论" },
  { key: "followerCount", label: "粉丝" },
  { key: "followingCount", label: "关注" },
];

type StatusRow = { label: string; count: number; share: number };

/*
 * Rows for the 稿件状态 table: one row per DISPLAYED status.
 *
 * Grouped by `articleStatusLabel` rather than by raw status because the label
 * map is what makes rows distinct (IN_REVIEW / REVIEW / REVIEWING are all
 * 审核中); grouping on the raw value would print two rows named 审核中. Unknown
 * statuses echo verbatim, exactly as the content list shows them.
 *
 * Not `countByStatus` from content-list.ts: that helper answers a different
 * question (three buckets for the overview panel) and would drop RETURNED and
 * any unrecognised status from a table whose whole point is the breakdown.
 */
function groupDraftsByStatus(drafts: MyArticleSummary[]): StatusRow[] {
  const counts = new Map<string, number>();
  for (const draft of drafts) {
    const label = articleStatusLabel(draft.status);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const total = drafts.length;
  return [...counts.entries()]
    .map(([label, count]) => ({
      label,
      count,
      share: total === 0 ? 0 : Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function StudioAnalyticsPage() {
  const { user } = useAuth();
  const [state, setState] = useState<InsightsState>({ kind: "loading" });
  // Drafts are a secondary nicety: a failed list must not blank the counters.
  const [drafts, setDrafts] = useState<MyArticleSummary[] | null>(null);
  const [works, setWorks] = useState<SpaceWorkItem[]>([]);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run `active` guard. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });

    meInsightsApi
      .get()
      .then((insights) => {
        if (active) setState({ kind: "ready", insights });
      })
      .catch(() => {
        if (active) setState({ kind: "error" });
      });

    articlesApi
      .listMine()
      .then((rows) => {
        if (active) setDrafts(rows);
      })
      .catch(() => {
        if (active) setDrafts(null);
      });

    if (user?.username) {
      usersApi
        .getUserWorks(user.username)
        .then((space) => {
          if (active) setWorks(space.works ?? []);
        })
        .catch(() => {
          if (active) setWorks([]);
        });
    } else {
      setWorks([]);
    }

    return () => {
      active = false;
    };
  }, [reloadKey, user?.username]);

  const statusRows = drafts && drafts.length > 0 ? groupDraftsByStatus(drafts) : [];
  const hasRows = statusRows.length > 0;
  const topWorks = [...works]
    .sort((a, b) => (b.likeCount ?? 0) + (b.bookmarkCount ?? 0) - ((a.likeCount ?? 0) + (a.bookmarkCount ?? 0)))
    .slice(0, 8);

  /* A table of zero rows would be a blank frame with a header — the strongest
     lie a data page can tell. The shell hands the empty state to `PageState`
     and renders no table at all (TableFrame's contract). */
  const tableEmptyState =
    drafts === null ? (
      <p
        data-testid="drafts-unavailable"
        className="text-center text-meta leading-6 text-muted-foreground"
      >
        暂时无法读取稿件列表，因此这里不显示数量。
      </p>
    ) : (
      <PageState
        kind="empty"
        title="还没有稿件"
        description="写下第一篇之后，这里会按状态分组列出稿件数与占比。"
      />
    );

  return (
    <div className="flex flex-col gap-5">
      {/* ── 卡片 1：页头 + 6 格创作数据带 ─────────────────────────────── */}
      <section className="overflow-hidden rounded-card border border-border/70 bg-card">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-4 sm:px-6">
          <h1 className="text-h2 font-semibold text-primary">创作数据分析</h1>
        </div>

        {state.kind === "loading" ? (
          <div className="border-t border-border/60 p-5 sm:p-6">
            <PageState kind="loading" />
          </div>
        ) : state.kind === "error" ? (
          <div className="flex flex-col gap-3 border-t border-border/60 p-5 sm:p-6">
            <PageState
              kind="error"
              title="数据加载失败"
              description="暂时无法读取你的创作数据，因此这里不显示任何数字。请稍后重试。"
            />
            <div className="text-center">
              <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                重新加载
              </Button>
            </div>
          </div>
        ) : (
          <div className="border-t border-border/60">
            <ul
              aria-label="创作数据"
              className="grid grid-cols-2 gap-px bg-border/60 sm:grid-cols-3 lg:grid-cols-6"
            >
              {METRICS.map((metric) => (
                <li key={metric.key} className="bg-card px-4 py-3.5">
                  <p className="text-caption text-muted-foreground">{metric.label}</p>
                  <p className="mt-1 flex items-baseline gap-1">
                    <span className="text-h2 font-semibold tabular-nums text-primary">
                      {state.insights[metric.key]}
                    </span>
                    {metric.unit ? (
                      <span className="text-caption text-muted-foreground">{metric.unit}</span>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* ── 下半区两栏：左（已发布作品表现），右（稿件状态） ─────────── */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section
          aria-labelledby="analytics-works-title"
          className="flex min-w-0 flex-col gap-4 rounded-card border border-border/70 bg-card p-5 sm:p-6"
        >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/60 pb-3">
          <h2 id="analytics-works-title" className="text-h3 font-semibold text-primary">
            已发布作品表现
          </h2>
        </div>

        {topWorks.length === 0 ? (
          <p className="text-meta text-muted-foreground">暂无已发布作品数据。</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {topWorks.map((work, index) => (
              <li
                key={work.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="w-5 shrink-0 text-center text-caption font-semibold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/articles/${encodeURIComponent(work.id)}`}
                      className="focus-ring block truncate rounded-sm text-meta font-medium text-foreground hover:text-accent-strong"
                    >
                      {work.title}
                    </Link>
                    {work.publishedAt ? (
                      <p className="mt-0.5 text-caption text-muted-foreground">
                        发布于 {formatRelativeTime(work.publishedAt) ?? work.publishedAt}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4 text-caption tabular-nums text-muted-foreground">
                  <span className="inline-flex items-center gap-1" title="点赞">
                    <Heart className="h-3.5 w-3.5" aria-hidden />
                    {work.likeCount ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1" title="收藏">
                    <Bookmark className="h-3.5 w-3.5" aria-hidden />
                    {work.bookmarkCount ?? 0}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

        <section
          aria-labelledby="analytics-drafts-title"
          className="flex min-w-0 flex-col gap-4 rounded-card border border-border/70 bg-card p-5 sm:p-6"
        >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 id="analytics-drafts-title" className="text-h3 font-semibold text-primary">
                稿件状态
              </h2>
              {drafts !== null ? (
                <span className="rounded-pill border border-border bg-muted/60 px-2.5 py-0.5 text-caption tabular-nums text-muted-foreground">
                  {drafts.length}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/studio/content"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              查看全部内容
            </Link>
            <Link
              to="/studio/submissions"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              我的投稿
            </Link>
          </div>
        </div>

        <TableFrame caption="稿件状态" emptyState={hasRows ? undefined : tableEmptyState}>
          <thead>
            <tr>
              <th scope="col">状态</th>
              <th scope="col">稿件数</th>
              <th scope="col">占比</th>
            </tr>
          </thead>
          <tbody>
            {statusRows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td className="tabular-nums text-foreground">{row.count}</td>
                <td className="tabular-nums text-muted-foreground">{row.share}%</td>
              </tr>
            ))}
          </tbody>
        </TableFrame>
        </section>
      </div>
    </div>
  );
}
