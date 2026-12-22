import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import type { ArticleOutlineItem } from "@/lib/article-markdown";
import { ArticleOutline } from "@/features/article/components/ArticleOutline";
import { useGuideCatalog } from "@/features/guide/use-guide-catalog";
import { cn } from "@/lib/cn";

const OVERVIEW_HREF = "/guide";

/**
 * Docs chrome for `/guide`, `/guide/:slug`, and `/rules`.
 *
 * Left: 概览 plus the published catalog from GET /guide.
 * Center: prose. Right (≥1280): on-this-page outline when the document has headings.
 */
export function GuideDocsShell({
  outline,
  asideRight,
  children,
}: {
  outline?: ArticleOutlineItem[];
  asideRight?: ReactNode;
  children: ReactNode;
}) {
  const hasOutline = Boolean(outline && outline.length > 0);

  return (
    <div
      data-guide-frame
      className="grid min-w-0 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[220px_minmax(0,46rem)_200px]"
    >
      <GuideCatalogNav />
      <div className="min-w-0">{children}</div>
      <aside
        data-guide-track="outline"
        aria-label={asideRight || hasOutline ? "本页" : undefined}
        aria-hidden={asideRight || hasOutline ? undefined : true}
        className="hidden min-w-0 xl:sticky xl:top-[calc(var(--shell-header-height)+2rem)] xl:block xl:self-start"
      >
        {asideRight || hasOutline ? (
          <div className="flex flex-col gap-5">
            {asideRight}
            {hasOutline ? (
              <ArticleOutline items={outline!} label="指南目录" rail hideEyebrow />
            ) : null}
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function GuideCatalogNav() {
  const { catalog } = useGuideCatalog();

  return (
    <nav
      aria-label="星语指南"
      className="min-w-0 lg:sticky lg:top-[calc(var(--shell-header-height)+2rem)] lg:self-start"
    >
      <p className="mb-2 px-2.5 text-xs font-semibold tracking-wide text-muted-foreground lg:mb-3">
        星语指南
      </p>
      {/*
        移动端横滚（2026-12-22）：目录标题是长 chip（「初识星语 · 阅读指南」），
        `flex-wrap` 自由换行会把最后一两项挤成孤行、间距忽大忽小（用户截图实测）。
        改为一行横向滚动——与发现页分类 Tab 同一套手法；`lg` 起仍是竖排侧栏。
      */}
      <ul className="flex flex-nowrap gap-1 overflow-x-auto border-b border-border pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:overflow-visible lg:border-b-0 lg:pb-0">
        <li className="shrink-0">
          <CatalogLink href={OVERVIEW_HREF} end>
            概览
          </CatalogLink>
        </li>
        {catalog.map((entry) => (
          <li key={entry.href} className="shrink-0">
            <CatalogLink href={entry.href}>{entry.title}</CatalogLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function CatalogLink({
  href,
  end,
  children,
}: {
  href: string;
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={href}
      end={end}
      className={({ isActive }) =>
        cn(
          "focus-ring flex items-center whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm transition-colors",
          isActive
            ? "bg-muted font-medium text-primary"
            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
        )
      }
    >
      {children}
    </NavLink>
  );
}
