import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { buttonVariants } from "@/components/ui/button";
import { EmptyRing, IllustrationSlot } from "./illustrations";

export type PageStateKind = "loading" | "error" | "empty";

const CONTENT: Record<PageStateKind, { title: string; hint: string }> = {
  loading: { title: "正在加载…", hint: "" },
  error: { title: "加载失败", hint: "请稍后重试。" },
  empty: { title: "暂无内容", hint: "" },
};

/**
 * Shared loading / error / empty states. Presentational only — the fetching,
 * retry and aria-live wiring lives in the pages that render it (discover,
 * topics, series, …).
 *
 * 2026-10-03 — artwork on `empty` only, and that restriction is the point:
 *
 *   - `empty` is a state the reader has to be oriented out of ("this is yours, it is
 *     just not filled yet"), which is what the drawing says.
 *   - `loading` is transient; drawing attention to it makes a wait feel longer.
 *   - `error` is a failure. A friendly illustration over "加载失败" reads as flippant,
 *     and the useful thing there is the retry, not a picture.
 *
 * It is on by default for `empty` because that state is a full page on 29 routes —
 * but it stays small (h-20) so the same component still works when a feature drops it
 * into a short section rather than a page. `illustration={false}` opts a caller out.
 */
export function PageState({
  kind,
  className,
  title,
  description,
  illustration,
  action,
}: {
  kind: PageStateKind;
  className?: string;
  /** Optional overrides so feature pages can explain their own state. */
  title?: string;
  description?: string;
  /** Set false to render an empty state with no artwork. */
  illustration?: boolean;
  /**
   * An in-place next step, meant primarily for `empty`. Design review 2026-12-11
   * found four pages whose empty state explained what would appear but offered
   * no way to make it appear (reports/appeals/comments/moments). The copy was
   * already an invitation; this prop gives it a door. Ignored on loading/error,
   * where the useful control is the page's retry, not a navigation.
   */
  action?: { label: string; to: string };
}) {
  const fallback = CONTENT[kind];
  const heading = title ?? fallback.title;
  const hint = description ?? fallback.hint;
  const showArt = illustration ?? kind === "empty";
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      aria-live="polite"
      data-testid={`page-state-${kind}`}
      className={cn("rounded-lg border border-border bg-card p-6 text-center", className)}
    >
      {showArt ? (
        <IllustrationSlot
          id="empty"
          fallback={<EmptyRing className="h-full w-full" />}
          className="mx-auto mb-4"
        />
      ) : null}
      <p className="text-sm font-medium text-foreground">{heading}</p>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
      {action && kind === "empty" ? (
        <Link
          to={action.to}
          className={cn(buttonVariants({ variant: "accent", size: "sm" }), "focus-ring mt-4")}
        >
          {action.label}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
