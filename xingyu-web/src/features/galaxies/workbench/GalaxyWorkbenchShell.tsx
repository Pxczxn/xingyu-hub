import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { ApiError } from "@/api/client";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type {
  GalaxyWorkbenchOverview,
  GalaxyWorkbenchSummary,
} from "@/api/galaxies/galaxies.types";
import { PageState } from "@/components/shared/PageState";
import { cn } from "@/lib/cn";
import { galaxyMemberRoleLabel, galaxyStatusLabel } from "../galaxy-labels";

export type WorkbenchContextValue = {
  overview: GalaxyWorkbenchOverview;
  refresh: () => void;
};

export function GalaxyWorkbenchShell({
  children,
}: {
  children: (ctx: WorkbenchContextValue) => ReactNode;
}) {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [workbenches, setWorkbenches] = useState<GalaxyWorkbenchSummary[]>([]);
  const [overview, setOverview] = useState<GalaxyWorkbenchOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      galaxiesApi.listMyWorkbenches().catch(() => []),
      galaxiesApi.getWorkbenchOverview(slug),
    ])
      .then(([list, data]) => {
        if (!active) return;
        setWorkbenches(list);
        setOverview(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        // 后端 detail 才是真因（403 仅成员 / 404 路径或星系不存在 / 5xx）。此前
        // 一律硬编码成「请确认你是星系成员」，把 404、网络失败都伪装成权限问题。
        setError(
          err instanceof ApiError
            ? err.problem.detail || "无法进入该星系工作台。"
            : "无法进入该星系工作台，请检查网络后重试。",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, reloadKey]);

  // 只有首屏才整页 loading：`refresh()`（暂停/恢复、审批后刷新计数）不应把
  // 已渲染的工作台整块换成一个转圈，否则用户刚点的操作像是把页面点没了。
  if (loading && !overview) {
    return <PageState kind="loading" />;
  }

  if (error || !overview) {
    return (
      <div className="space-y-4">
        <PageState kind="empty" title="无法访问工作台" description={error ?? "星系不存在"} />
        <p className="text-center">
          <Link to="/galaxies" className="text-meta text-accent-strong hover:underline">
            返回星系广场
          </Link>
        </p>
      </div>
    );
  }

  const base = `/galaxies/${encodeURIComponent(overview.slug)}/workbench`;
  const tabs = [
    { label: "总览与待办", to: base, end: true },
    { label: "内容与合集", to: `${base}/content`, end: false },
    { label: "组织与治理", to: `${base}/governance`, end: false },
    { label: "设置", to: `${base}/settings`, end: false },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-card border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/galaxies/${encodeURIComponent(overview.slug)}`}
              className="focus-ring inline-flex items-center gap-1 text-caption text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              公开主页
            </Link>
            <span className="text-border">/</span>
            <div className="relative inline-flex items-center">
              <select
                aria-label="切换星系工作台"
                value={overview.slug}
                onChange={(e) =>
                  navigate(`/galaxies/${encodeURIComponent(e.target.value)}/workbench`)
                }
                className="appearance-none rounded-control border border-border/70 bg-surface-sunken py-1 pl-3 pr-7 text-sm font-semibold text-primary focus:outline-none"
              >
                {workbenches.length > 0 ? (
                  workbenches.map((wb) => (
                    <option key={wb.galaxyId} value={wb.slug}>
                      {wb.name}
                    </option>
                  ))
                ) : (
                  <option value={overview.slug}>{overview.name}</option>
                )}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden
              />
            </div>
            <span className="rounded-pill border border-border/70 bg-surface-sunken px-2 py-0.5 text-caption text-foreground-soft">
              {galaxyMemberRoleLabel(overview.myRole)}
            </span>
            {overview.status !== "ACTIVE" ? (
              <span className="rounded-pill bg-destructive/10 px-2 py-0.5 text-caption text-destructive">
                {galaxyStatusLabel(overview.status)}
              </span>
            ) : null}
          </div>
        </div>

        <nav aria-label="工作台导航" className="mt-4 flex flex-wrap gap-2 border-t border-border/60 pt-3">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  "rounded-pill px-3.5 py-1.5 text-meta font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-surface-sunken hover:text-primary",
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </header>

      {children({
        overview,
        refresh: () => setReloadKey((k) => k + 1),
      })}
    </div>
  );
}
