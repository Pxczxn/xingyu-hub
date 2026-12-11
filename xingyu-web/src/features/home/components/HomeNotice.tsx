import { Link } from "react-router-dom";
import { Megaphone } from "lucide-react";
import type { AnnouncementSummary } from "@/api/common.types";

/*
 * HomeNotice — the home page's own INLINE notice line.
 *
 * WHERE IT SITS, AND WHY
 * It renders between the masthead and the feed tabs, on the same left edge as
 * both. It is NOT a card and NOT a rail module:
 *
 *   - Not a rail module: announcements are time-sensitive, and the rail stacks
 *     BELOW the feed on a narrow screen — a notice down there is a notice nobody
 *     reads. (The old `AnnouncementPanel` is a rail module by its own doc comment
 *     and is currently unreferenced; it is left in place for a later cleanup.)
 *   - Not a card: a bordered box for one line of text would read as a third
 *     surface on a page whose whole opening is deliberately surface-free, and it
 *     would compete with the feed panel for "this is a container".
 *
 * It is a plain line — icon, title, one trailing link — so it costs the page one
 * text row and zero decoration. The page renders it only when an announcement
 * actually exists; with none, it contributes nothing at all, not an empty box.
 *
 * Data contract unchanged: it takes the same `AnnouncementSummary` the rail panel
 * took, and shows only the newest one, because a one-line notice is one line.
 */

export function HomeNotice({ item, className }: { item: AnnouncementSummary; className?: string }) {
  const href = `/announcements/${encodeURIComponent(item.id)}`;

  return (
    <div data-testid="home-notice" className={className}>
      <div className="flex items-stretch overflow-hidden rounded-lg border border-border/70 bg-surface-sunken/50 text-sm">
        <Link
          to={href}
          className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5 text-foreground-muted transition-colors hover:bg-surface-sunken/90 hover:text-foreground"
        >
          <Megaphone className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span className="shrink-0 rounded border border-border/70 bg-card px-1.5 py-0.5 text-[11px] font-medium text-foreground-soft">
            公告
          </span>
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
        </Link>
        <Link
          to="/announcements"
          className="focus-ring flex shrink-0 items-center justify-center border-l border-border/70 px-4 py-2.5 text-xs font-medium text-foreground-soft transition-colors hover:bg-card hover:text-foreground"
        >
          全部 ›
        </Link>
      </div>
    </div>
  );
}
