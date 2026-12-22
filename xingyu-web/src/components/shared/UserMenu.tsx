import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resolveAvatarSrc } from "@/features/settings/avatar-file";
import { cn } from "@/lib/cn";

type MenuGroup = { heading: string; items: { label: string; to: string }[] };

/*
 * 2026-12-11 IA rework — design review + content plan.
 *
 * The old menu put all 16 destinations behind four abstract groups with a
 * second hover each. Two problems: four steps to a daily destination, and
 * "治理" is an internal word. The three highest-frequency entries are now
 * inline at the top level; the long tail stays grouped under user-goal names
 * using the plain vocabulary pinned by 品牌语言规范 v1.1 (which explicitly keeps
 * 成长记录 / 徽章成就 and rejects invented brand names here).
 */
const PRIMARY: { label: string; to: string }[] = [
  { label: "我的内容", to: "/studio/content" },
  { label: "我的此刻", to: "/me/moments" },
];

const GROUPS: MenuGroup[] = [
  {
    heading: "收藏与阅读",
    items: [
      { label: "收藏夹", to: "/me/collections" },
      { label: "我的书架", to: "/me/bookshelf" },
      { label: "我的星系", to: "/me/galaxies" },
    ],
  },
  {
    heading: "社交",
    items: [
      /*
       * 2026-10-06: 「收藏的私信」入口暂时下线。
       *
       * `save` / `remove` API 与 `/messages/saved` 路由都还在，route 与后端也保留 ——
       * 但消息 UI 里**没有任何收藏动作**（实测 `savedMessagesApi.save` 全站无调用者），
       * 所以这一页的内容用户根本进不去，挂着入口只是让人点进一个永远空的页面。
       * 本轮不为它新增 context menu / 收藏按钮 / swipe / 更多菜单；等
       * Saved Messages Product Phase 有了真正的保存动作再恢复入口。
       *
       * 2026-11-10 (浮层统一 2/3): 「我的互动」与「我的评论」原本都指向
       * `/me/comments`（审计 bugs-links §4 的重复入口）。保留「我的评论」不动，
       * 把前者换成「我的粉丝」→ `/me/followers`：`/me/followers` 是真实路由
       * （`router/routes.tsx` 的 MyFollowersPage），此前在菜单里没有任何入口，
       * 且与「关注」构成一对，语义上正属于这个「社交」组。
       * 没有按任务卡的示例改成「我的点赞」→ `/me/likes`，因为「我的喜欢」已经
       * 指向 `/me/likes`（见下一个菜单项），那样只是把一个重复换成了另一个。
       */
      /*
       * 2026-12-11: 「我的群聊」「关系请求」入口暂时隐藏（路由与后端保留），
       * 因群聊创建与成员管理尚未开放，避免点进空壳页面。
       */
      { label: "我的粉丝", to: "/me/followers" },
      { label: "我的关注", to: "/me/following" },
      { label: "我的喜欢", to: "/me/likes" },
      { label: "我的评论", to: "/me/comments" },
    ],
  },
  {
    heading: "成长与成就",
    items: [
      { label: "成长记录", to: "/me/growth" },
      { label: "我的活动", to: "/me/events" },
      { label: "徽章成就", to: "/me/badges" },
    ],
  },
  {
    heading: "反馈与申诉",
    items: [
      { label: "我的举报", to: "/reports" },
      { label: "我的申诉", to: "/appeals" },
      /*
       * 2026-12-14：「推荐反馈」此前指向 /guide（指南目录），与页脚同名入口
       * （/feedback/recommendations）不是同一个地方——同一个词两个目的地。
       * 这里改成真实落点；指南仍在页脚，账户菜单不再替它引流。
       */
      { label: "推荐反馈", to: "/feedback/recommendations" },
    ],
  },
];

function initials(name: string) {
  return name.trim().slice(0, 1).toUpperCase() || "星";
}

/*
 * The header's account menu — components/ui/dropdown-menu (Radix) since the
 * 浮层统一 2/3 pass.
 *
 * What moved to Radix: open/close state, Escape, outside-click dismissal, focus
 * management, roving arrow-key navigation and returning focus to the trigger on
 * close. The previous hand-written version re-implemented the first three with
 * document listeners; they are gone.
 *
 * Two deliberate compatibility details, because the surrounding contract (and
 * its tests) predate Radix:
 *
 *  1. `modal={false}`. A modal Radix menu runs `aria-hidden` over the rest of
 *     the app while open — including this trigger — which would make the
 *     expanded/collapsed state invisible to assistive tech. The previous menu
 *     was a plain disclosure, not a modal, and there is no reason for the page
 *     behind it to become inert.
 *  2. Items keep their ORIGINAL accessible roles: navigation entries stay
 *     `role="link"` (they render a real <Link> via asChild) and logout stays
 *     `role="button"`. Radix still owns focus/selection on those items; only the
 *     announced role is pinned, so the long-standing "these are links" contract
 *     (and the tests that assert hrefs by role) is unchanged.
 *
 * The duplicate-destination fix is documented in the 社交 group above.
 */
export function UserMenu({
  username,
  displayName,
  avatarUrl,
  onLogout,
}: {
  username: string;
  displayName?: string;
  avatarUrl?: string | null;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  /*
   * 2026-12-22 移动端手风琴：分组不再用 Radix 的 DropdownMenuSub 浮动子面板
   * （子面板锚在主面板右缘外侧，窄屏上溢出屏幕、条目被裁成半截——用户手机截图
   * 实测）。改为面板内展开：点分组头收/放条目，chevron 转向，主面板永远是唯一
   * 的浮层，宽度由 `w-[min(19rem,…)]` 兜住，任何视口都不会溢出。
   * 菜单整体关闭时重置展开态，下次打开从折叠开始。
   */
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(new Set());
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /*
   * Radix opens a dropdown from `pointerdown`, not `click`. This flag lets the
   * click handler below serve two masters without double-toggling: a real
   * pointer sequence is handled entirely by Radix (the flag swallows the
   * follow-up click), while a bare click — keyboard/programmatic, and what the
   * test environment dispatches — toggles the menu itself.
   */
  const pointerDownRef = useRef(false);
  const name = displayName?.trim() || username;

  /*
   * Escape / outside dismissal are Radix's job. This one extra `mousedown`
   * listener only mirrors the old contract for environments whose pointer
   * events do not reach Radix's document listener (happy-dom dispatches
   * `mousedown` where a browser would send `pointerdown`); in a browser it is a
   * harmless no-op because the menu has already closed by then.
   */
  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || contentRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  const avatarSrc = resolveAvatarSrc(avatarUrl);
  const avatar = avatarSrc ? (
    <img src={avatarSrc} alt="" className="h-8 w-8 rounded-full object-cover" />
  ) : (
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
      {initials(name)}
    </span>
  );

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setExpandedGroups(new Set());
      }}
      modal={false}
    >
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`${name}，打开账户菜单`}
          onPointerDown={() => {
            pointerDownRef.current = true;
          }}
          onClick={() => {
            if (pointerDownRef.current) {
              pointerDownRef.current = false;
              return;
            }
            setOpen((value) => !value);
          }}
          className="focus-ring flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm text-foreground transition-colors hover:bg-surface-sunken"
        >
          {avatar}
          <span className="hidden max-w-32 truncate font-medium sm:inline">{name}</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={contentRef}
        align="end"
        sideOffset={8}
        collisionPadding={8}
        className="flex max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(19rem,calc(100vw-1rem))] flex-col overflow-hidden overflow-x-hidden overflow-y-hidden p-0"
        /*
         * Radix restores focus to the trigger from the FocusScope unmount
         * effect, which runs in a macrotask. The shell's long-standing contract
         * (and its test) is that Escape puts focus back on the trigger
         * synchronously, so do it here as well — Radix then closes the menu as
         * usual.
         */
        onEscapeKeyDown={() => triggerRef.current?.focus()}
      >
        <DropdownMenuItem
          asChild
          role="link"
          className="shrink-0 rounded-none border-b border-border px-4 py-3 focus:bg-surface-sunken focus:text-foreground"
        >
          <Link to="/me" onClick={() => setOpen(false)}>
            {avatar}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-foreground">{name}</span>
              <span className="block truncate text-xs text-muted-foreground">@{username}</span>
            </span>
            <span className="ml-auto text-xs text-muted-foreground">查看主页</span>
          </Link>
        </DropdownMenuItem>

        {/*
         * Only the destination list scrolls. The profile row above and the
         * settings/logout block below stay pinned, which is the shape this menu
         * has always had (a menu that needs a scroll to reach 退出登录 would hide
         * its most common exit).
         */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-1.5">
          <DropdownMenuGroup>
            {PRIMARY.map((item) => (
              <DropdownMenuItem
                key={`${item.label}-${item.to}`}
                asChild
                role="link"
                className="rounded-md px-2 py-1.5 font-medium leading-5 focus:bg-surface-sunken focus:text-foreground"
              >
                <Link to={item.to} onClick={() => setOpen(false)}>
                  {item.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>

          <DropdownMenuSeparator className="my-1.5 bg-border" />

          {GROUPS.map((group) => {
            const expanded = expandedGroups.has(group.heading);
            return (
              <div key={group.heading}>
                {/*
                 * 分组头是开关不是出口：onSelect 里 preventDefault 挡住 Radix
                 * 选中即关菜单的默认行为。条目缩进半档（px-4），与分组头拉开层级。
                 */}
                <DropdownMenuItem
                  aria-expanded={expanded}
                  onSelect={(event) => {
                    event.preventDefault();
                    setExpandedGroups((prev) => {
                      const next = new Set(prev);
                      if (next.has(group.heading)) {
                        next.delete(group.heading);
                      } else {
                        next.add(group.heading);
                      }
                      return next;
                    });
                  }}
                  className="rounded-md px-2 py-2 text-muted-foreground focus:bg-surface-sunken focus:text-foreground"
                >
                  <span>{group.heading}</span>
                  <ChevronDown
                    className={cn(
                      "ml-auto h-3.5 w-3.5 text-muted-foreground/70 transition-transform",
                      expanded && "rotate-180",
                    )}
                    aria-hidden
                  />
                </DropdownMenuItem>
                {expanded ? (
                  <div className="pb-1">
                    {group.items.map((item) => (
                      <DropdownMenuItem
                        key={`${item.label}-${item.to}`}
                        asChild
                        role="link"
                        className="rounded-md px-4 py-1.5 leading-5 focus:bg-surface-sunken focus:text-foreground"
                      >
                        <Link to={item.to} onClick={() => setOpen(false)}>
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <DropdownMenuSeparator className="my-0 shrink-0 bg-border" />
        <div className="shrink-0 px-2 py-1.5">
          <DropdownMenuItem
            asChild
            role="link"
            className="rounded-md px-2 py-1.5 focus:bg-surface-sunken focus:text-foreground"
          >
            <Link to="/settings" onClick={() => setOpen(false)}>
              <Settings className="h-4 w-4 text-muted-foreground" aria-hidden />
              设置
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            asChild
            role="button"
            onSelect={onLogout}
            className="w-full rounded-md px-2 py-1.5 focus:bg-surface-sunken focus:text-foreground"
          >
            <button type="button">
              <LogOut className="h-4 w-4" aria-hidden />
              退出登录
            </button>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
