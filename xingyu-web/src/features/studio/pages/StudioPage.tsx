import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  FileText,
  Heart,
  Layers,
  Library,
  MessageSquare,
  PenLine,
  Plus,
  Settings2,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ContentSummary } from "@/api/common.types";
import { homeApi } from "@/api/home/home.api";
import { meInsightsApi } from "@/api/moments/moments.api";
import type { InsightsView } from "@/api/moments/moments.types";
import { submissionsApi } from "@/api/submissions/submissions.api";
import type { ReviewSubmissionDetailView } from "@/api/submissions/submissions.types";
import {
  isSubmissionPending,
  submissionStatusLabel,
  submissionTitle,
} from "@/api/submissions/submissions.types";
import { useAuth } from "@/features/auth/auth.store";
import { formatRelativeTime } from "@/lib/relative-time";
import { staggerDelay } from "@/lib/stagger";

type Remote<T> = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: T };

const OVERVIEW: ReadonlyArray<{
  key: keyof InsightsView;
  label: string;
  unit?: string;
  icon: LucideIcon;
}> = [
  { key: "articleCount", label: "已发布文章", unit: "篇", icon: FileText },
  { key: "likeCount", label: "获得喜欢", icon: Heart },
  { key: "commentCount", label: "收到评论", icon: MessageSquare },
  { key: "followerCount", label: "粉丝", icon: Users },
];

function draftTitle(draft: ContentSummary): string {
  return draft.title?.trim() || "未命名草稿";
}

function formatUpdatedLabel(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return formatRelativeTime(trimmed) ?? trimmed;
}

export function StudioPage() {
  const { user } = useAuth();

  const [drafts, setDrafts] = useState<Remote<ContentSummary[]>>({ kind: "loading" });
  const [pending, setPending] = useState<Remote<ReviewSubmissionDetailView[]>>({ kind: "loading" });
  const [insights, setInsights] = useState<Remote<InsightsView>>({ kind: "loading" });

  useEffect(() => {
    let active = true;

    homeApi
      .getMyHome()
      .then((home) => {
        if (active) setDrafts({ kind: "ready", data: home.draftArticles ?? [] });
      })
      .catch(() => {
        if (active) setDrafts({ kind: "error" });
      });

    submissionsApi
      .listMine()
      .then((rows) => {
        if (active) setPending({ kind: "ready", data: rows });
      })
      .catch(() => {
        if (active) setPending({ kind: "error" });
      });

    meInsightsApi
      .get()
      .then((data) => {
        if (active) setInsights({ kind: "ready", data });
      })
      .catch(() => {
        if (active) setInsights({ kind: "error" });
      });

    return () => {
      active = false;
    };
  }, []);

  const recentDrafts = drafts.kind === "ready" ? drafts.data.slice(0, 3) : [];
  const primaryDraft = recentDrafts[0] ?? null;
  const secondaryDrafts = recentDrafts.slice(1);
  const waiting =
    pending.kind === "ready" ? pending.data.filter((item) => isSubmissionPending(item.status)) : [];

  return (
    <div className="flex flex-col gap-6">
      {/* ── 顶卡：欢迎头 + 4 格核心数据 ─────────────────────────────────── */}
      <section
        aria-labelledby="studio-title"
        className="overflow-hidden rounded-card border border-border/70 bg-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-6">
          <div className="min-w-0">
            <h1 id="studio-title" className="text-h2 font-semibold text-primary">
              星坊
            </h1>
            <p className="mt-1 text-meta text-muted-foreground">
              {user?.username ? `${user.username}，欢迎回来` : "欢迎回来"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="focus-ring inline-flex items-center gap-1.5 rounded-control bg-primary px-4 py-2 text-meta font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  新建
                  <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem asChild>
                  <Link to="/studio/content/new" className="flex items-center gap-2">
                    <PenLine className="h-4 w-4" aria-hidden />
                    写新文章
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/studio/series/new" className="flex items-center gap-2">
                    <Layers className="h-4 w-4" aria-hidden />
                    创建星册
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="border-t border-border/60">
          {insights.kind === "ready" ? (
            <ul
              aria-label="数据概览"
              className="grid grid-cols-2 gap-px bg-border/60 sm:grid-cols-4"
            >
              {OVERVIEW.map((metric) => {
                const Icon = metric.icon;
                return (
                  <li key={metric.key} className="bg-card px-5 py-4">
                    <div className="flex items-center gap-1.5 text-caption text-muted-foreground">
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span>{metric.label}</span>
                    </div>
                    <p className="mt-1.5 flex items-baseline gap-1">
                      <span className="text-h2 font-semibold tabular-nums text-primary">
                        {insights.data[metric.key]}
                      </span>
                      {metric.unit ? (
                        <span className="text-caption text-muted-foreground">{metric.unit}</span>
                      ) : null}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : insights.kind === "error" ? (
            <p
              className="px-5 py-4 text-meta text-muted-foreground sm:px-6"
              data-testid="insights-unavailable"
            >
              暂时无法读取数据概览。
            </p>
          ) : (
            <p className="px-5 py-4 text-meta text-muted-foreground sm:px-6" role="status">
              正在读取数据…
            </p>
          )}
        </div>
      </section>

      {/* ── 主体两栏：左（继续创作 + 待处理事项），右（快速入口） ──────────── */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_272px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* 继续创作 */}
          <section
            aria-labelledby="studio-drafts-title"
            className="rounded-card border border-border/70 bg-card p-5 sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="studio-drafts-title" className="text-h3 font-semibold text-primary">
                继续创作
              </h2>
              <Link
                to="/studio/content?tab=drafts"
                className="focus-ring inline-flex items-center gap-1 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
              >
                管理草稿
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>

            {drafts.kind === "loading" ? (
              <p className="py-4 text-meta text-muted-foreground" role="status">
                正在读取草稿…
              </p>
            ) : drafts.kind === "error" ? (
              <p
                className="rounded-control border border-border/60 bg-surface-sunken/50 px-4 py-3 text-meta leading-6 text-muted-foreground"
                data-testid="draft-unavailable"
              >
                暂时无法读取你的草稿，因此这里不显示最近编辑的一篇。你仍然可以直接写新文章。
              </p>
            ) : primaryDraft ? (
              <div className="flex flex-col gap-3">
                <Link
                  to={`/studio/content/${encodeURIComponent(primaryDraft.id)}`}
                  className="group focus-ring flex flex-wrap items-center justify-between gap-4 rounded-control border border-border-strong/35 bg-muted/50 px-4 py-3.5 transition-colors hover:border-border-strong/60 hover:bg-muted/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-meta font-semibold text-primary">
                      {draftTitle(primaryDraft)}
                    </p>
                    {formatUpdatedLabel(primaryDraft.updatedAt) ? (
                      <p className="mt-1 text-caption text-muted-foreground">
                        最近更新于 {formatUpdatedLabel(primaryDraft.updatedAt)}
                      </p>
                    ) : null}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-chip border border-border-strong/40 bg-card px-3 py-1.5 text-caption font-medium text-primary transition-colors group-hover:border-primary/40">
                    继续编辑
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>

                {secondaryDrafts.length > 0 ? (
                  <ul className="divide-y divide-border/60 border-t border-border/60">
                    {secondaryDrafts.map((item) => {
                      const updated = formatUpdatedLabel(item.updatedAt);
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <Link
                              to={`/studio/content/${encodeURIComponent(item.id)}`}
                              className="focus-ring block truncate rounded-sm text-meta text-foreground hover:text-accent-strong"
                            >
                              {draftTitle(item)}
                            </Link>
                          </div>
                          <div className="flex shrink-0 items-center gap-3 text-caption text-muted-foreground">
                            {updated ? <span className="tabular-nums">{updated}</span> : null}
                            <Link
                              to={`/studio/content/${encodeURIComponent(item.id)}`}
                              className="focus-ring rounded-sm text-accent-strong hover:underline"
                            >
                              编辑
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : (
              <div className="rounded-control border border-dashed border-border px-4 py-5">
                <p className="text-meta text-muted-foreground">
                  还没有草稿，点击右上角「新建」开始创作。
                </p>
              </div>
            )}
          </section>

          {/* 待处理事项 */}
          {pending.kind === "error" ? (
            <div
              className="rounded-card border border-border/70 bg-card px-5 py-4 text-meta text-muted-foreground"
              data-testid="pending-unavailable"
            >
              暂时无法读取审核进度，因此这里不显示待处理事项。
            </div>
          ) : waiting.length > 0 ? (
            <section
              aria-labelledby="studio-pending-title"
              className="rounded-card border border-border/70 bg-card p-5 sm:p-6"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 id="studio-pending-title" className="text-h3 font-semibold text-primary">
                    待处理事项
                  </h2>
                  <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption tabular-nums text-muted-foreground">
                    {waiting.length}
                  </span>
                </div>
                <Link
                  to="/studio/submissions"
                  className="focus-ring inline-flex items-center gap-1 rounded-sm text-caption text-muted-foreground transition-colors hover:text-accent-strong"
                >
                  全部投稿
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>

              <ul aria-label="待处理事项" className="divide-y divide-border/60">
                {waiting.map((item, index) => (
                  <li
                    key={item.id}
                    className="animate-rise-in flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-1 last:pb-0"
                    style={{ animationDelay: staggerDelay(index) }}
                  >
                    <span className="min-w-0 truncate text-meta font-medium text-primary">
                      {submissionTitle(item)}
                    </span>
                    <span className="flex shrink-0 items-center gap-3 text-caption text-muted-foreground">
                      <span className="rounded-pill border border-border px-2 py-0.5">
                        {submissionStatusLabel(item.status)}
                      </span>
                      <Link
                        to={`/studio/submissions/${encodeURIComponent(item.id)}`}
                        className="focus-ring rounded-sm text-accent-strong hover:underline"
                      >
                        查看详情
                      </Link>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* 右侧快捷入口 */}
        <aside
          aria-label="快速入口"
          className="rounded-card border border-border/70 bg-card p-4 xl:sticky xl:top-[calc(var(--shell-header-height)+2rem)]"
        >
          <h2 className="mb-3 text-meta font-semibold text-primary">快速入口</h2>
          <ul className="flex flex-col gap-1">
            <li>
              <Link
                to="/studio/content"
                className="focus-ring flex items-center justify-between rounded-control px-3 py-2 text-meta text-foreground transition-colors hover:bg-muted/70"
              >
                <span className="flex items-center gap-2">
                  <Library className="h-4 w-4 text-muted-foreground" aria-hidden />
                  管理我的内容
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
            <li>
              <Link
                to="/studio/categories"
                className="focus-ring flex items-center justify-between rounded-control px-3 py-2 text-meta text-foreground transition-colors hover:bg-muted/70"
              >
                <span className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-muted-foreground" aria-hidden />
                  创作设置
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
            {user?.username ? (
              <li>
                <Link
                  to={`/u/${encodeURIComponent(user.username)}`}
                  className="focus-ring flex items-center justify-between rounded-control px-3 py-2 text-meta text-foreground transition-colors hover:bg-muted/70"
                >
                  <span className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" aria-hidden />
                    查看我的主页
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ) : null}
            <li>
              <Link
                to="/studio/analytics"
                className="focus-ring flex items-center justify-between rounded-control px-3 py-2 text-meta text-foreground transition-colors hover:bg-muted/70"
              >
                <span className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-muted-foreground" aria-hidden />
                  查看数据分析
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
