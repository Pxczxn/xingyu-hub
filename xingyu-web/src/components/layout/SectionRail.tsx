import type { ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/lib/cn";

/*
 * SectionRail — the sticky side rail.
 *
 * BELONGS TO: SK1 阅读栏 / SK3 控制台 / SK6 信息流 (the trailing 220–300 rail)
 * and SK7 阅读器 (the same object on the leading edge, as a contents rail).
 * AXIS: R = 错 — this is the "main column + side track" rhythm that breaks a
 * single vertical column.
 *
 * Presentational only: it owns stickiness and the landmark, never content.
 * The headless `<h2>` exists so the rail is announced by name (A §5: side
 * rails must be semanticised) without inventing a visible title that every
 * caller would then have to suppress.
 *
 * `self-start` is load-bearing: a stretched grid item sizes to its neighbour,
 * so the rail grows with the feed and sticky has no travel. It must size to
 * its own content. There is no nested `overflow-y: auto` — the page scrollbar
 * is the only scroller.
 *
 * Sticky `top` matches `#main.content-shell`'s `md:py-8` (2rem). `header + 1rem`
 * is tighter than the in-flow offset, so the rail climbs toward the header on
 * the first scroll.
 */
export type SectionRailProps = {
  /** Landmark name. Rendered as a visually hidden `<h2>`. */
  label: string;
  children: ReactNode;
  className?: string;
};

export function SectionRail({ label, children, className }: SectionRailProps) {
  const headingId = useId();

  return (
    <aside
      aria-labelledby={headingId}
      className={cn(
        "min-w-0 rounded-card [overflow-anchor:none] scrollbar-none",
        "lg:sticky lg:top-[calc(var(--shell-header-height)+1rem)] lg:max-h-[calc(100vh-var(--shell-header-height)-2rem)] lg:overflow-y-auto lg:self-start",
        className,
      )}
    >
      <h2 id={headingId} className="sr-only">
        {label}
      </h2>
      {children}
    </aside>
  );
}
