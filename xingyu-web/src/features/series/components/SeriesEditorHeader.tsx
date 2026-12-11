import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import type { SeriesStatus } from "@/api/series/series.types";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { SeriesStatusBadge } from "./SeriesStatusBadge";

type SeriesEditorHeaderProps = {
  id: string;
  title: string;
  status: SeriesStatus;
  activeTab: "edit" | "articles";
  meta?: string;
};

export function SeriesEditorHeader({
  id,
  title,
  status,
  activeTab,
  meta,
}: SeriesEditorHeaderProps) {
  const encodedId = encodeURIComponent(id);
  const tabs = [
    { key: "edit" as const, label: "基本信息", to: `/studio/series/${encodedId}/edit` },
    { key: "articles" as const, label: "章节编排", to: `/studio/series/${encodedId}/articles` },
  ];

  return (
    <header className="rounded-card border border-border/70 bg-card px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/studio/series"
          className="focus-ring inline-flex w-fit items-center gap-1 rounded-sm text-meta text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          返回星册管理
        </Link>
        {status === "ACTIVE" ? (
          <Link
            to={`/series/${encodedId}`}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            查看公开页
          </Link>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <h1 className="min-w-0 break-words text-h2 font-semibold text-primary">{title}</h1>
        <SeriesStatusBadge status={status} />
      </div>
      {meta ? <p className="mt-1 text-caption text-muted-foreground">{meta}</p> : null}

      <nav
        aria-label="星册编辑导航"
        className="mt-4 border-t border-border/60 pt-3"
      >
        <div className="inline-flex flex-wrap rounded-pill border border-border bg-surface-sunken/70 p-0.5">
          {tabs.map((tab) => {
            const isCurrent = tab.key === activeTab;
            return (
              <Link
                key={tab.key}
                to={tab.to}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "focus-ring rounded-pill px-3.5 py-1.5 text-meta font-medium transition-colors",
                  isCurrent
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
