import { ArrowRight, BookOpen, Users } from "lucide-react";
import { Link } from "react-router-dom";
import type { PublicSeriesSummary } from "@/api/series/series.types";
import { SeriesCover } from "@/components/visual/SeriesCover";

/*
 * One series in the plaza's work grid.
 *
 * Shape: a book jacket on the left, the work's facts on the right. That is
 * deliberately NOT the topics card skeleton (glyph + name, paragraph, fact row
 * with an action) — a series is a WORK you enter and read through, so the
 * cover carries the identity here and the text column behaves like a jacket
 * blurb. Two columns on desktop, one on a phone.
 *
 * The whole card is the link. There is no nested control, so the single target
 * is honest: clicking anywhere opens the series detail, which owns the chapter
 * navigation and the subscribe action. `focus-ring` is on the anchor itself, so
 * keyboard focus outlines the card rather than an invisible inner box.
 *
 * Hover is limited to the border deepening and the title warming to the accent;
 * no lift, no shadow, no movement of the card. A catalogue should feel settled.
 *
 * The footer (`mt-auto`) puts author and length on one line across cards in the
 * same row. Height is never fixed: the cover's 3:4 ratio sets the floor and a
 * long blurb grows the card instead of clipping it.
 */
export function SeriesWorkCard({
  item,
  showAuthor = true,
  showCategory = true,
}: {
  item: PublicSeriesSummary;
  /** The profile page already names the author in its header — repeating it on every card is noise. */
  showAuthor?: boolean;
  showCategory?: boolean;
}) {
  const author = item.author.displayName?.trim() || `@${item.author.username}`;

  return (
    <li className="min-w-0">
      <Link
        to={`/series/${encodeURIComponent(item.id)}`}
        data-testid="series-work-card"
        className="group focus-ring flex h-full gap-3.5 rounded-card border border-border/80 bg-card p-4 transition-[border-color,background-color] duration-200 hover:border-foreground/20 hover:bg-surface-sunken/40"
      >
        <SeriesCover
          stableKey={`${item.id}:${item.slug}`}
          title={item.title}
          coverUrl={item.coverUrl}
          variant="poster"
          className="w-[72px] self-start sm:w-[76px]"
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {showCategory && item.category ? (
            <span className="mb-1 truncate text-[11px] font-medium text-accent-strong/85">
              {item.category}
            </span>
          ) : null}
          {/* The title is the one thing a reader scans for; everything else is support. */}
          <h3 className="line-clamp-2 text-card font-semibold leading-snug text-primary transition-colors group-hover:text-accent-strong">
            {item.title}
          </h3>

          {item.description ? (
            <p className="mt-1.5 line-clamp-2 text-meta leading-5 text-muted-foreground">
              {item.description}
            </p>
          ) : null}

          {/*
            Two anchors, one per side. On the plaza the left slot is the author and
            the right slot holds length + CTA. On a profile the author is already in
            the identity band, so the left slot carries the length instead of being
            left blank — otherwise the whole footer collapses into a lone right-
            aligned block that reads as detached from the title.
          */}
          <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-caption text-muted-foreground">
            {showAuthor ? (
              <span className="min-w-0 truncate" title={author}>
                {author}
              </span>
            ) : item.chapterCount > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {item.chapterCount} 章
              </span>
            ) : null}
            <span className="flex shrink-0 items-center gap-2">
              {showAuthor && item.chapterCount > 0 ? (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {item.chapterCount} 章
                </span>
              ) : null}
              {typeof item.subscriberCount === "number" && item.subscriberCount > 0 ? (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {item.subscriberCount}
                </span>
              ) : null}
              {/*
               * 整卡就是一个链接，footer 再写「查看系列」是同一句话讲两遍，读屏
               * 名称也被拉长。只留一个箭头作 affordance，hover 时轻微右移。
               */}
              <ArrowRight
                className="h-3.5 w-3.5 text-muted-foreground/50 transition-all group-hover:translate-x-0.5 group-hover:text-accent-strong"
                aria-hidden
              />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
