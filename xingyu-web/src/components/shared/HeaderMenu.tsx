import { useEffect, useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/*
 * Shared chrome for the header bell and the header mailbox.
 *
 * The card hangs under its icon. Width and list height follow the viewport
 * and the root font size: a phone keeps the card inside the screen, a wide
 * desktop does not grow it into a second column.
 *
 * 2026-12-22 移动端底部抽屉：卡片形态（挂在图标下、占大半屏、四周留白）在手机
 * 上既用不满宽度，空态时又像一块悬空的「破 modal」（用户截图实测）。<sm 改为
 * 贴底全宽抽屉——移动端通知/私信的标准形态，点遮罩/Esc/右上 X 关闭；`sm` 起
 * 保持桌面卡片。两个容器共用同一个触发按钮与同一套 header / body / footer 结构。
 */

const CARD_WIDTH = "w-[min(24rem,calc(100vw-2rem))]";
const LIST_MAX_HEIGHT = "max-h-[min(32rem,70dvh)]";
const MOBILE_SHEET_QUERY = "(max-width: 639px)";

/* 与 MomentsPage 的紧凑视口探测同一套手法；无 matchMedia 的环境回退桌面。 */
function useMobileSheet(): boolean {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(MOBILE_SHEET_QUERY).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(MOBILE_SHEET_QUERY);
    const onChange = (event: MediaQueryListEvent) => setMobile(event.matches);
    mql.addEventListener?.("change", onChange);
    return () => mql.removeEventListener?.("change", onChange);
  }, []);
  return mobile;
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden
      className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[length:var(--type-caption)] font-semibold leading-none text-accent-foreground ring-2 ring-card"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function HeaderMenu({
  label,
  count,
  icon,
  title,
  open,
  onOpenChange,
  headerAction,
  footer,
  children,
  contentClassName,
  bodyClassName,
}: {
  label: string;
  count: number;
  icon: ReactNode;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  /** Replaces the default card width. The bell keeps the shared width. */
  contentClassName?: string;
  /** Replaces the default scrolling list. A chat panel needs a fixed body. */
  bodyClassName?: string;
}) {
  const mobile = useMobileSheet();

  /* 触发按钮两个形态共用：open 是受控的（Radix 的 open/onOpenChange），
     手动 onClick 足够，不依赖 PopoverTrigger/SheetTrigger 的绑定。 */
  const triggerButton = (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => onOpenChange(!open)}
      className="focus-ring relative flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground"
    >
      {icon}
      <UnreadBadge count={count} />
    </button>
  );

  if (mobile) {
    /* 抽屉里 body 高度交给 flex 分配：聊天面板（传了 bodyClassName）保持纵向
       flex 布局、由抽屉定高；列表体（默认）自身滚动。 */
    const sheetBodyClassName = bodyClassName
      ? "flex min-h-0 flex-1 flex-col overflow-hidden"
      : "min-h-0 flex-1 overflow-y-auto";
    return (
      <>
        {triggerButton}
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent
            side="bottom"
            aria-describedby={undefined}
            className="[&>button]:hidden flex h-[min(38rem,85dvh)] flex-col rounded-t-card border-border bg-card p-0"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
              <SheetTitle className="min-w-0 truncate text-sm font-semibold text-foreground">
                {title}
              </SheetTitle>
              {headerAction}
              <SheetClose className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground">
                <X className="h-4 w-4" aria-hidden />
                <span className="sr-only">关闭</span>
              </SheetClose>
            </div>
            <div className={sheetBodyClassName} data-header-menu-list>
              {children}
            </div>
            {footer ? (
              <div className="shrink-0 border-t border-border px-4 py-2.5">{footer}</div>
            ) : null}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className={cn(
          contentClassName ?? CARD_WIDTH,
          "overflow-hidden rounded-card border-border bg-card p-0 text-foreground shadow-floating",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">{title}</h2>
          {headerAction}
        </div>
        <div className={cn(bodyClassName ?? cn(LIST_MAX_HEIGHT, "overflow-y-auto"))} data-header-menu-list>
          {children}
        </div>
        {footer ? <div className="border-t border-border px-4 py-2.5">{footer}</div> : null}
      </PopoverContent>
    </Popover>
  );
}
