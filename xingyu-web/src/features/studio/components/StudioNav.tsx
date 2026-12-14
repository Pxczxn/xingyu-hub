import { Link, useLocation } from "react-router-dom";
import { BarChart3, Gauge, Library, Settings2, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
};

const STUDIO_NAV: ReadonlyArray<NavItem> = [
  {
    label: "概览",
    to: "/studio",
    icon: Gauge,
    isActive: (pathname) => pathname === "/studio",
  },
  {
    label: "内容管理",
    to: "/studio/content",
    icon: Library,
    isActive: (pathname) =>
      pathname.startsWith("/studio/content") ||
      pathname.startsWith("/studio/series") ||
      pathname.startsWith("/studio/submissions"),
  },
  {
    label: "数据分析",
    to: "/studio/analytics",
    icon: BarChart3,
    isActive: (pathname) => pathname.startsWith("/studio/analytics"),
  },
  {
    label: "创作设置",
    to: "/studio/categories",
    icon: Settings2,
    isActive: (pathname) =>
      pathname.startsWith("/studio/categories") ||
      pathname.startsWith("/studio/collaboration"),
  },
  /*
   * 2026-12-14：`/studio/collaboration` 此前在全站没有任何站内入口——路由、
   * 页面、写入接口（POST /collaboration/invites）都在，只能靠手输 URL 打开。
   * 协作邀请是创作区的常规动作，给它一个导航项，而不是继续当孤岛。
   */
  {
    label: "协作邀请",
    to: "/studio/collaboration",
    icon: Users,
    isActive: (pathname) => pathname.startsWith("/studio/collaboration"),
  },
];

export function StudioNav() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="星坊导航"
      className="min-w-0 rounded-card border border-border/70 bg-card p-3 lg:sticky lg:top-[calc(var(--shell-header-height)+2rem)] lg:max-h-[calc(100vh-var(--shell-header-height)-3rem)] lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
        {STUDIO_NAV.map((item) => {
          const Icon = item.icon;
          const active = item.isActive(pathname);
          return (
            <li key={item.to} className="shrink-0">
              <Link
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring flex items-center gap-2.5 whitespace-nowrap rounded-control px-3 py-2 text-meta transition-colors",
                  active
                    ? "bg-primary font-medium text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
