import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

/**
 * OverviewStats — the one shared shape for "概览" number rows across the
 * /me/* pages. Before this component, the same concept rendered at three type
 * steps (text-meta 14px in moments, text-title 18px in bookshelf/galaxies/
 * events, text-metric 36px in likes/follow): a reader moving between pages had
 * to re-learn which number mattered.
 *
 * The chosen shape — caption label above, metric value below — is the one that
 * FollowListPage and MyLikesPage already used, i.e. the majority form. It reads
 * as a column, so several of these line up without `justify-between` pushing
 * label and value to opposite ends of a wide card.
 *
 * Presentational only: callers own the data and the copy. `value` accepts a
 * string so a page can degrade honestly (e.g. "—" when a source failed) rather
 * than faking a zero.
 */
export type OverviewStat = {
  label: string;
  value: string;
  icon?: LucideIcon;
  to?: string;
};

export function OverviewStats({
  stats,
  className,
  labelClassName,
  valueClassName,
}: {
  stats: OverviewStat[];
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {stats.map((stat) => {
        const Icon = stat.icon;
        const inner = (
          <>
            <dt
              className={cn(
                "flex items-center gap-2 text-caption text-muted-foreground",
                labelClassName,
              )}
            >
              {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
              {stat.label}
            </dt>
            <dd
              className={cn(
                "mt-1 text-metric leading-none tabular-nums text-foreground",
                valueClassName,
              )}
            >
              {stat.value}
            </dd>
          </>
        );
        return (
          <div key={`${stat.label}-${stat.value}`} className="min-w-0">
            {stat.to ? (
              <Link
                to={stat.to}
                className="focus-ring block rounded-sm transition-colors hover:text-accent-strong"
              >
                {inner}
              </Link>
            ) : (
              inner
            )}
          </div>
        );
      })}
    </dl>
  );
}
