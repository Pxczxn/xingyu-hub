import { Outlet } from "react-router-dom";
import { SettingsNav } from "@/features/settings/components/SettingsNav";

/*
 * Settings shell (Phase 2A-1).
 *
 * Shared frame: section nav + the page's own content. Auth is on the route
 * (RequireAuth), not here. The area title 「设置」 sits at the top of the nav
 * rail (2026-11-28) — a full-width page header above the split was a second
 * masthead on every settings page.
 *
 * The 200px rail waits for `lg`, the same point the shell swaps the hamburger
 * for the desktop nav. Below `lg` the nav wraps and the form keeps the full box.
 */
export function SettingsLayout() {
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <SettingsNav />
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
