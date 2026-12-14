import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { underlineTabClassName, underlineTabListClassName } from "@/components/ui/underline-tabs";

/*
 * 发现分类入口。文章留在 /discover（type 查询区分），榜单 /rank、动态 /moments、
 * 系列 /series、创作者 /creators 各自列表页。这一排 Tab 覆盖发现区的全部落点。
 *
 * 2026-11-26：从"浅蓝胶囊"改成与首页/星系同一套下划线 Tab。
 * 原因不是好看，是层级：胶囊版和侧栏的「最新/精选/兴趣」用了完全相同的
 * `px-4 py-1.5 rounded-full + bg-blue-50`，于是页面上出现两排一样重的导航
 * （一排跨页跳转、一排原地筛选），读者分不出哪个是"我在哪"、哪个是"怎么看"。
 * 分类是区域级导航 → 下划线；排序是列表级筛选 → 文字切换（见 DiscoverSortControl）。
 *
 * 2026-12-07 IA 收敛：撤销「推荐」Tab（与文章 Tab 同源流、高度重复），
 * 新增「动态」直连 /discover?type=MOMENT——复用现有发现流，零新页面。
 *
 * 2026-12-08 P1 定稿：「榜单」落 /rank（榜单从 /topics 搬出，/topics 还给
 * 话题目录页）。/discover?type=MOMENT 仍可达（deep link），只是不再点亮 Tab。
 *
 * 2026-12-14：把「榜单」正式加入这一排。此前 /rank 是一个没有任何入口的孤岛：
 * 只有 `/topics` 时代的旧链接和手输 URL 能到，而且高亮还被错算成「文章」。
 * 榜单是发现区的一级落点（裸 /discover 就重定向到这里，主导航「发现」也指向
 * 它），既然它是第一屏，就必须在分类栏里有自己的位置。
 */
const ITEMS = [
  { id: "events", label: "活动", to: "/events" },
  { id: "articles", label: "文章", to: "/discover?type=ARTICLE" },
  { id: "rank", label: "榜单", to: "/rank" },
  { id: "series", label: "星册", to: "/series" },
  { id: "creators", label: "创作者", to: "/creators" },
] as const;

/*
 * 高亮只认「这个 Tab 自己拥有的路径」。
 *
 * /topics 与 /topics/:slug 是话题目录与话题详情，由页面内的面包屑/返回表示
 * 层级，不点亮任何分类 Tab —— 它们是发现流的筛选结果，不是一个分类。
 */
function currentId(pathname: string): (typeof ITEMS)[number]["id"] | null {
  if (pathname === "/events" || pathname.startsWith("/events/")) return "events";
  if (pathname === "/discover") return "articles";
  if (pathname === "/rank") return "rank";
  if (pathname === "/series") return "series";
  if (pathname === "/creators") return "creators";
  return null;
}

export function DiscoverTabs() {
  const { pathname } = useLocation();
  const current = currentId(pathname);

  /*
   * 2026-12-14：这一排现在是 5 个 Tab，窄屏必然横向滚动（`snap-x`,
   * `overflow-x-auto`）。此前没有任何"把当前项带进视野"的动作：直接打开
   * `/creators`（或从外链/通知进来）时，高亮的「创作者」停在屏幕右缘之外，
   * 读者看到的是一排都不亮的 Tab —— 和自己所在的页面矛盾。
   * 挂载和路径变化后把当前项滚进最近的边缘（`inline: nearest`），已经在
   * 视野里时不动，也不会顺带纵向跳页（`block: nearest`）。
   */
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const node = activeRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    node.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [pathname]);

  return (
    <nav aria-label="发现" className={underlineTabListClassName}>
      {ITEMS.map((item) => {
        const active = item.id === current;
        return (
          <Link
            key={item.id}
            ref={active ? activeRef : undefined}
            to={item.to}
            aria-current={active ? "page" : undefined}
            className={cn(underlineTabClassName(active))}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
