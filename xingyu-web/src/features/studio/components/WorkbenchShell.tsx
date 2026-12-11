import { Outlet } from "react-router-dom";
import { StudioNav } from "@/features/studio/components/StudioNav";

/*
 * Studio workbench shell — the shared frame for every studio page EXCEPT the editor
 * and collaboration invite acceptance.
 *
 * ⚠️ THE SHELL CARRIES NO HEADING, AND THAT IS A HARD CONSTRAINT —
 * `studio-2n-routes.test.tsx` asserts that on `/studio/categories` there is NO
 * heading named 「创作中心」. Each child page renders its own single `<h1>`.
 */
export function WorkbenchShell() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[204px_minmax(0,1fr)]">
      <StudioNav />
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
