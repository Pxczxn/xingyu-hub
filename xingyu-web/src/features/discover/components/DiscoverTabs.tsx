import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { underlineTabClassName, underlineTabListClassName } from "@/components/ui/underline-tabs";

/*
 * 发现分类入口。文章留在 /discover（type 查询区分），榜单 /rank、动态 /moments、
 * 系列 /series、创作者 /creators 各自列表页。五个页面共用这一排 Tab。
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
 * 话题目录页）；「动态」直指 /moments——发布是动态的核心动作，切片 Tab 会
 * 把作者领到没有发布入口的地方。/discover?type=MOMENT 仍可达（deep link），
 * 只是不再点亮 Tab。
 */
const ITEMS = [
  { id: "events", label: "活动", to: "/events" },
  { id: "articles", label: "文章", to: "/discover?type=ARTICLE" },
  { id: "series", label: "星册", to: "/series" },
  { id: "creators", label: "创作者", to: "/creators" },
] as const;

function currentId(pathname: string, _search: string): (typeof ITEMS)[number]["id"] | null {
  if (pathname === "/events" || pathname.startsWith("/events/")) return "events";
  if (pathname === "/series") return "series";
  if (pathname === "/creators") return "creators";
  if (pathname === "/discover" || pathname === "/rank") return "articles";
  return null;
}

export function DiscoverTabs() {
  const { pathname, search } = useLocation();
  const current = currentId(pathname, search);

  return (
    <nav aria-label="发现" className={underlineTabListClassName}>
      {ITEMS.map((item) => {
        const active = item.id === current;
        return (
          <Link
            key={item.id}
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
