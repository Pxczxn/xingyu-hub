import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Layers, PenLine } from "lucide-react";
import { seriesApi } from "@/api/series/series.api";
import type { SeriesSummary } from "@/api/series/series.types";
import { PageState } from "@/components/shared/PageState";
import { Button, buttonVariants } from "@/components/ui/button";
import { StudioContentSubTabs } from "@/features/studio/components/StudioSubTabs";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/relative-time";
import { GeneratedSeriesCover } from "../components/GeneratedSeriesCover";
import { SeriesStatusBadge } from "../components/SeriesStatusBadge";

type LoadState = "loading" | "error" | "ready";

function formatSeriesTime(value: string): string {
  return formatRelativeTime(value) ?? value;
}

export function SeriesListPage() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<SeriesSummary[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    seriesApi
      .listMine()
      .then((data) => {
        if (!active) return;
        setItems(data);
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const activeCount = items.filter((item) => item.status === "ACTIVE").length;
  const archivedCount = items.filter((item) => item.status === "ARCHIVED").length;
  const chapterTotal = items.reduce((sum, item) => sum + (item.chapterCount ?? 0), 0);

  return (
    <div className="flex flex-col gap-5">
      {/* ── 卡片 1：与内容管理完全同构的顶卡 + 4 格横向量化带 ────────────── */}
      <section className="overflow-hidden rounded-card border border-border/70 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <h1 className="sr-only">我的星册</h1>
          <StudioContentSubTabs active="series" />

          <Link to="/studio/series/new" className={cn(buttonVariants({ size: "sm" }), "shrink-0 gap-1.5")}>
            <Layers className="h-3.5 w-3.5" aria-hidden />
            创建星册
          </Link>
        </div>

        {loadState === "ready" ? (
          <div className="border-t border-border/60">
            <ul aria-label="星册统计" className="grid grid-cols-2 gap-px bg-border/60 sm:grid-cols-4">
              <li className="bg-card px-5 py-3.5">
                <p className="text-caption text-muted-foreground">星册总数</p>
                <p className="mt-1 text-h2 font-semibold tabular-nums text-primary">{items.length}</p>
              </li>
              <li className="bg-card px-5 py-3.5">
                <p className="text-caption text-muted-foreground">公开中</p>
                <p className="mt-1 text-h2 font-semibold tabular-nums text-primary">{activeCount}</p>
              </li>
              <li className="bg-card px-5 py-3.5">
                <p className="text-caption text-muted-foreground">已归档</p>
                <p className="mt-1 text-h2 font-semibold tabular-nums text-primary">{archivedCount}</p>
              </li>
              <li className="bg-card px-5 py-3.5">
                <p className="text-caption text-muted-foreground">章节合计</p>
                <p className="mt-1 text-h2 font-semibold tabular-nums text-primary">{chapterTotal}</p>
              </li>
            </ul>
          </div>
        ) : null}
      </section>

      {/* ── 卡片 2：系列列表 ─────────────────────────────────────────── */}
      <section className="flex min-w-0 flex-col gap-5 rounded-card border border-border/70 bg-card p-5 sm:p-6">
        {loadState === "loading" ? (
          <PageState kind="loading" className="border-0 bg-transparent py-12" />
        ) : null}

        {loadState === "error" ? (
          <div className="flex flex-col items-center gap-4 py-12 text-center">
            <PageState
              kind="error"
              description="星册列表加载失败，请稍后重试。"
              className="border-0 bg-transparent p-0"
            />
            <Button variant="outline" size="sm" onClick={load}>
              重新加载
            </Button>
          </div>
        ) : null}

        {loadState === "ready" && items.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-meta font-medium text-foreground">还没有星册</p>
            <p className="mt-1 text-caption text-muted-foreground">
              先创建一本星册，再把已有文章编排进去。
            </p>
            <div className="mt-4 flex justify-center">
              <Link to="/studio/series/new" className={cn(buttonVariants({ size: "sm" }))}>
                创建第一本星册
              </Link>
            </div>
          </div>
        ) : null}

        {loadState === "ready" && items.length > 0 ? (
          <ul className="divide-y divide-border/60" data-testid="series-rows">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <div className="h-14 w-11 shrink-0 overflow-hidden rounded-md border border-border/60">
                    <GeneratedSeriesCover seriesKey={item.id} title={item.title} coverUrl={item.coverUrl} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="min-w-0 break-words text-meta font-semibold text-primary">
                        {item.title}
                      </h2>
                      <SeriesStatusBadge status={item.status} />
                    </div>
                    {item.description ? (
                      <p className="line-clamp-2 break-words text-caption leading-5 text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted-foreground">
                      <span className="tabular-nums">{`${item.chapterCount} 章`}</span>
                      <span aria-hidden className="text-border">
                        ·
                      </span>
                      <span>{`更新于 ${formatSeriesTime(item.updatedAt)}`}</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    to={`/studio/series/${encodeURIComponent(item.id)}/articles`}
                    className={cn(buttonVariants({ size: "sm" }))}
                  >
                    管理章节
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                  <Link
                    to={`/studio/series/${encodeURIComponent(item.id)}/edit`}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  >
                    <PenLine className="h-3.5 w-3.5" aria-hidden />
                    编辑信息
                  </Link>
                  {item.status === "ACTIVE" ? (
                    <Link
                      to={`/series/${encodeURIComponent(item.id)}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                    >
                      查看公开页
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
