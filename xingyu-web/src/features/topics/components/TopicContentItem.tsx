import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { ContentSummary } from "@/api/common.types";
import { contentHref } from "@/components/shared/ContentCard";
import { cn } from "@/lib/cn";

const TYPE_LABELS: Record<string, string> = { ARTICLE: "文章", SERIES: "星册", MOMENT: "此刻" };

/*
 * One row of a topic's content list.
 *
 * NO TIMESTAMP IS RENDERED. `updatedAt` on this rail is
 * `ExplorationService` → `document.getIndexedAt()` — the moment the search-index row was
 * last written. It moves on an operator rebuild and on unrelated writes, so it is neither
 * a publication time nor a content-update time; 「27 天前」 would assert a fact the data
 * does not carry. It returns only when the index can carry a real content time.
 *
 * Dropping it also removes this row's ONLY separator. The meta line used to read
 * `author · 27 天前 [文章]`, and that 「·」 was written between two hardcoded slots — so it
 * would have been left dangling in front of the type chip whenever the author was
 * missing, which the payload allows. Nothing needs separating now.
 *
 * The container is conditional too: an item with no author, no avatar and no type renders
 * no empty meta line, and the title then loses its `mt-2` rather than leaving a stray gap.
 *
 * 2026-10-13 (批次 04) — `className` / `style` are forwarded to the row itself, because
 * the row IS the animation target: the detail page staggers these in with
 * `animate-rise-in`, and a wrapper div around each row would be worse than useless —
 * it would turn every row into its own parent's only child, so the `last:border-0`
 * separator rule would fire on all of them and the list would lose every divider.
 */
export function TopicContentItem({
  item,
  className,
  style,
}: {
  item: ContentSummary;
  className?: string;
  style?: CSSProperties;
}) {
  const typeLabel = item.objectType ? TYPE_LABELS[item.objectType.toUpperCase()] : undefined;
  const authorInitial = (item.authorName ?? "").trim().charAt(0).toUpperCase();
  const hasMeta = Boolean(item.avatar || item.authorName || typeLabel);

  return (
    <article
      className={cn("flex gap-4 border-b border-border/50 py-4 last:border-0", className)}
      style={style}
    >
      <div className="min-w-0 flex-1">
        {hasMeta ? (
          <div
            data-testid="topic-item-meta"
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            {/*
             * 类型徽章前置：混合流里「这是什么」是第一识别要素，和 discover 列表
             * 同一约定（描边安静胶囊，不用 bg-muted 填充块）。
             */}
            {typeLabel ? (
              <span className="shrink-0 rounded-chip border border-border/70 px-1.5 py-0.5 text-foreground-subtle">
                {typeLabel}
              </span>
            ) : null}
            {item.avatar ? (
              <img src={item.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
            ) : item.authorName ? (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-caption">
                {authorInitial}
              </span>
            ) : null}
            {item.authorName ? <span className="truncate">{item.authorName}</span> : null}
          </div>
        ) : null}
        <Link
          to={contentHref(item)}
          className={`focus-ring block text-[length:var(--type-h3)] font-semibold leading-7 text-primary hover:text-accent-strong ${
            hasMeta ? "mt-2" : ""
          }`}
        >
          {item.title}
        </Link>
        {item.summary ? (
          <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">
            {item.summary}
          </p>
        ) : null}
      </div>
      {item.cover ? (
        <img
          src={item.cover}
          alt=""
          className="hidden h-24 w-40 shrink-0 rounded-md object-cover sm:block"
          loading="lazy"
        />
      ) : null}
    </article>
  );
}
