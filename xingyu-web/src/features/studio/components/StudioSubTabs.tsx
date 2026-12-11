import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

type ContentTabKey = "article" | "series" | "moment" | "submissions";
type SettingsTabKey = "categories" | "collaboration";

const CONTENT_SUB_TABS: ReadonlyArray<{ key: ContentTabKey; label: string; to: string }> = [
  { key: "article", label: "文章", to: "/studio/content" },
  { key: "series", label: "星册", to: "/studio/series" },
  { key: "moment", label: "此刻", to: "/studio/content?type=moment" },
  { key: "submissions", label: "审核记录", to: "/studio/submissions" },
];

const SETTINGS_SUB_TABS: ReadonlyArray<{ key: SettingsTabKey; label: string; to: string }> = [
  { key: "categories", label: "空间分类", to: "/studio/categories" },
  { key: "collaboration", label: "协作管理", to: "/studio/collaboration" },
];

export function StudioContentSubTabs({ active }: { active: ContentTabKey }) {
  return (
    <nav
      aria-label="内容类型"
      className="inline-flex flex-wrap rounded-pill border border-border bg-surface-sunken/70 p-0.5"
    >
      {CONTENT_SUB_TABS.map((tab) => {
        const isCurrent = tab.key === active;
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
    </nav>
  );
}

export function StudioSettingsSubTabs({ active }: { active: SettingsTabKey }) {
  return (
    <nav
      aria-label="创作设置"
      className="inline-flex flex-wrap rounded-pill border border-border bg-surface-sunken/70 p-0.5"
    >
      {SETTINGS_SUB_TABS.map((tab) => {
        const isCurrent = tab.key === active;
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
    </nav>
  );
}
