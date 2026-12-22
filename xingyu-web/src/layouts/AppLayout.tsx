import { Suspense, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { PageState } from "@/components/shared/PageState";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/shared/UserMenu";
import { PageErrorBoundary } from "@/components/shared/RouteErrorPage";
import { NotificationToaster } from "@/features/notifications/toast/NotificationToaster";
import { useNotificationToasts } from "@/features/notifications/toast/notification-toast.context";
import { Compass, Home, Menu, MessageSquare, Orbit, PenLine, Search, X } from "lucide-react";
import { notificationsApi } from "@/api/notifications/notifications.api";
import { usersApi } from "@/api/users/users.api";
import type { ProfileDetail } from "@/api/users/users.types";
import { useAuth } from "@/features/auth/auth.store";
import { buildLoginPath } from "@/features/auth/login-return-path";
import { useChatSocket } from "@/features/chat/chat-socket.context";
import { MessageMenu } from "@/features/messages/MessageMenu";
import { getMessagePanelFocus } from "@/features/messages/message-panel-focus";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { onUnreadChanged } from "@/features/notifications/unread-sync";
import { cn } from "@/lib/cn";

/*
 * App shell for Web V2.
 * Follows docs/design-system/MASTER.md "Shell": global nav, search,
 * 创作 -> /studio, user entry -> profile. Navigation uses React Router <Link>.
 * Icons come from lucide-react (no emoji used as real icons).
 *
 * Phase 2I-2: the notification entry is a bell popover (328px card under the
 * icon), with a live unread badge. It used to be a link straight to
 * /notifications. The full page still exists; the bell no longer leaves the
 * current route. The old note here
 * read "Message/notification panels are deliberately NOT implemented this
 * round", which meant the shell had no notification entry at all.
 *
 * Phase 2I-3 landed the message centre, so the 私信 entry is now a REAL link to
 * /messages with its own unread count. (A stale comment here claimed the inbox
 * was unbuilt and the icon deliberately absent — both had stopped being true.)
 *
 * 2026-09-29: the user entry became a MENU (components/shared/UserMenu.tsx) instead of the
 * fourteen /me/* links that used to sit inline in the header. The prototype's header ends at
 * 创作 / 通知 / 私信 / 用户菜单, and a wall of links is not a user menu. That component is now
 * the ONLY entry point for those routes — read its header before changing it.
 *
 * 2026-10-06: this file no longer opens a WebSocket. The whole tab shares ONE connection
 * through `ChatSocketProvider` (see features/chat), and this component only SUBSCRIBES to it
 * for the message badge and the floating toast. It used to hold its own socket plus its own
 * `GET /messages` fetch while MailboxPage did the same again — two sockets per tab fighting
 * over the server's single session per user.
 *
 * 2026-10-03 (layout pass) — three shell defects, all measured:
 *
 *   1. The shell had NO mobile navigation. The nav was `hidden md:flex` and the
 *      search `hidden lg:block`, with no disclosure control anywhere, so below
 *      768px the only reachable destinations were the logo, 创作 (hidden under
 *      640px too) and 登录/注册. Five of the seven nav destinations were simply
 *      unreachable on a phone. `MobileNav` below fixes that.
 *   2. The search box was a native `<form action="/search" method="get">`. That
 *      is a real document navigation: it tore down the SPA and re-downloaded the
 *      entry bundle. `/search` already reads `?q=` through `useSearchParams`, so the
 *      route contract is unchanged — only the submit handler needed to change.
 *   3. No skip link, so a keyboard user tabbed through the whole header on every
 *      route before reaching content.
 *
 * The mobile panel is rendered CONDITIONALLY, not hidden with CSS. Two reasons:
 * the DOM stays honest (no duplicate nav landmarks for assistive tech), and the
 * route tests that query `getByRole("link", { name: "发现" })` would otherwise
 * match two nodes and fail.
 */

/*
 * 一级导航共四条：首页 / 此刻 / 发现 / 星系。
 *
 * 2026-12-08：发现的第一落点从裸 /discover（无高亮 Tab 的混合流，与文章 Tab
 * 高度重复）改为榜单页——内容门户的第一屏应该是榜。P1 二次收敛：榜单正式路径
 * 是 /rank，/topics 还给话题目录页，「发现」随之指向 /rank（本文件此前注释已
 * 这么写、代码却仍指向 /discover?type=ARTICLE，2026-12-14 对齐为 /rank）。
 * 文章、星册、创作者、活动从发现页的分类 Tab 进入，仍保留各自路由。
 * 动态留在 /moments，指南在页脚和账户菜单。
 * 「发现」高亮覆盖它统领的列表：/discover、/rank、/series、/creators、/events
 * 以及话题目录 /topics。
 */
const NAV_ITEMS: {
  label: string;
  to: string;
  icon: typeof Home;
  active: (pathname: string) => boolean;
}[] = [
  { label: "首页", to: "/", icon: Home, active: (pathname) => pathname === "/" },
  {
    label: "此刻",
    to: "/moments",
    icon: MessageSquare,
    active: (pathname) => pathname === "/moments" || pathname.startsWith("/moments/"),
  },
  {
    label: "发现",
    to: "/rank",
    icon: Compass,
    active: (pathname) =>
      pathname === "/discover" ||
      pathname.startsWith("/discover/") ||
      pathname === "/rank" ||
      pathname.startsWith("/rank/") ||
      pathname === "/topics" ||
      pathname.startsWith("/topics/") ||
      pathname === "/series" ||
      pathname.startsWith("/series/") ||
      pathname === "/creators" ||
      pathname.startsWith("/creators/") ||
      pathname === "/events" ||
      pathname.startsWith("/events/"),
  },
  {
    label: "星系",
    to: "/galaxies",
    icon: Orbit,
    active: (pathname) => pathname === "/galaxies" || pathname.startsWith("/galaxies/"),
  },
];

/**
 * Global search. Submits through the router instead of the browser.
 *
 * `method="get"` is deliberately NOT kept as a no-JS fallback: this app has no
 * server-rendered shell to fall back to, so the attribute would only ever cause
 * the full page load it used to cause.
 */
function SearchForm({
  className,
  inputClassName,
  onSubmitted,
}: {
  className?: string;
  inputClassName?: string;
  onSubmitted?: () => void;
}) {
  const navigate = useNavigate();
  /*
   * 头部搜索是 40px，移动抽屉里是 44px（触摸目标）。高度留在 `heightClass`
   * 里按需给，而不是两处都写 —— 同时挂 `h-10 h-11` 只是让样式表顺序决定
   * 谁赢，读代码的人看不出最终是哪一个。
   */
  const heightClass = inputClassName?.includes("h-") ? undefined : "h-10";

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get("q");
        const keyword = typeof value === "string" ? value.trim() : "";
        onSubmitted?.();
        navigate(keyword ? `/search?q=${encodeURIComponent(keyword)}` : "/search");
      }}
    >
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70"
        aria-hidden
      />
      <input
        type="search"
        name="q"
        placeholder="搜索文章、星册、此刻、星友"
        aria-label="搜索"
        className={cn(
          "w-full",
          heightClass,
          "rounded-lg border border-input bg-surface-sunken/80 pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-accent-line focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring",
          inputClassName,
        )}
      />
    </form>
  );
}

export function AppLayout() {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [myProfile, setMyProfile] = useState<ProfileDetail | null>(null);

  /*
   * Mobile navigation drawer plumbing (2026-11-10, Radix migration).
   *
   * The hamburger is both the trigger AND the close control (it flips to an X
   * while open), so `ui/sheet` (= Radix Dialog) hands focus back to it on close.
   * Everything else the drawer used to hand-roll — Esc, backdrop dismissal,
   * body scroll lock, the focus trap — now belongs to Radix.
   *
   * This ref is the only piece kept locally: the sheet should open with focus on
   * the first destination rather than on the search field (an opened drawer is a
   * navigation affordance first, a search box second, and focusing the input
   * would pop the on-screen keyboard over the links).
   */
  const navContentRef = useRef<HTMLDivElement>(null);

  // The authenticated account payload only carries login identity. The real
  // community avatar is owned by GET /me/profile, so load that existing
  // profile contract for the account menu instead of inventing a second field.
  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setMyProfile(null);
      return;
    }
    usersApi
      .getMyProfile()
      .then((profile) => {
        if (active) setMyProfile(profile);
      })
      .catch(() => {
        if (active) setMyProfile(null);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // A panel that survives navigation is a trap on a phone: the user taps a
  // destination, the page changes underneath, and the sheet is still covering it.
  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  /*
   * The drawer only exists below `lg`. If the window is widened past it while
   * the sheet is open (rotate / resize on a tablet) the CSS hides the panel, but
   * a modal left open would keep the page scroll-locked with no visible control
   * to release it. Close it explicitly; Radix restores focus to the hamburger,
   * which is hidden at this width, so focus simply falls back to the page.
   */
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setNavOpen(false);
    };
    desktop.addEventListener("change", onDesktop);
    return () => desktop.removeEventListener("change", onDesktop);
  }, []);

  /*
   * Unread notification badge.
   *
   * Source: `GET /api/v1/notifications/unread-count` — a single COUNT of the
   * session user's unread rows. It replaced `GET /api/v1/home`'s
   * `unreadNotifications` field (2026-10-06): that endpoint assembles the whole
   * home feed — recommendations, card enrichment and all — to answer a question
   * about one badge, and the badge is the only thing the shell ever read from it.
   *
   * It is read here rather than in each page so the shell shows it on every route.
   *
   * A failure leaves the previous server count in place. Before the first
   * successful read the count is null, which renders as no badge — the same
   * rule as the message badge. The count is read again when the tab becomes
   * visible and once a minute while it stays visible, so a like or follow that
   * arrives during a session can show up without a full reload.
   */
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setUnread(null);
      return;
    }
    // Drop the previous account's count before the next read lands.
    setUnread(null);
    const load = () => {
      void notificationsApi
        .getUnreadCount()
        .then((count) => {
          if (active) setUnread(count);
        })
        .catch(() => {
          // Keep the last confirmed count. A failed read is not "zero unread".
        });
    };
    load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60_000);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [isAuthenticated, user?.username]);

  /*
   * In-session sync with the notification page.
   *
   * The page and the shell are separate components with no shared store, so
   * reading a notification on /notifications used to leave this badge showing the
   * old number until a reload. The page now publishes the SERVER-confirmed count
   * after a successful mark-read / read-all (features/notifications/unread-sync),
   * and the badge applies it verbatim. Nothing is published on a failed write, so
   * a failed read can never silently decrement the badge.
   *
   * Reusing the `window` CustomEvent pattern already used for auth changes rather
   * than introducing a store — see the note in unread-sync.ts.
   */
  useEffect(() => {
    if (!isAuthenticated) return;
    return onUnreadChanged((count) => setUnread(count));
  }, [isAuthenticated]);

  /*
   * Unread message badge + live message toast — both from the shared chat provider
   * (2026-10-06).
   *
   * This component used to fetch `GET /api/v1/messages` itself AND hold its own
   * WebSocket, while MailboxPage did both again with a second socket. The server
   * keeps one session per user, so those two closed each other every few seconds and
   * the badge went stale whenever its socket was the one that got closed.
   *
   * Now there is exactly one connection and one conversation list for the whole tab:
   * the header badge, the mailbox rows and the open thread read the same value, and
   * a `message` / `read` frame refreshes it once for all of them. `unreadTotal === null`
   * means "not read yet" and renders as no badge — a missing count must never be drawn
   * as zero.
   *
   * The toast keeps its three guards: skip our own messages (the frame fans out to the
   * sender's other devices too), skip the conversation we are reading, and skip
   * guests. Our own user id comes from the provider (it is learned from the socket's
   * `connected` frame — neither /me nor /me/profile returns an id).
   */
  const { subscribe, myUserId } = useChatSocket();
  const { push } = useNotificationToasts();
  const selfUserIdRef = useRef<string | null>(null);
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  selfUserIdRef.current = myUserId;

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribe((event) => {
      if (event.kind !== "message") return;
      const message = event.message;
      if (message?.senderId && message.senderId === selfUserIdRef.current) return;
      if (pathnameRef.current === `/messages/${event.conversationId}`) return;
      if (getMessagePanelFocus() === event.conversationId) return;
      push({
        category: "MESSAGE",
        title: "收到一条新私信",
        body: message?.recalledAt ? "［消息已撤回］" : message?.body,
        href: `/messages/${event.conversationId}`,
      });
    });
  }, [isAuthenticated, subscribe, push]);

  /*
   * The article editor is the ONE stated exception to 「Shell 不动」 (plan §一:
   * 「唯一例外是编辑器页（§3.6），它使用独立全宽布局」). `.content-shell` is 90% of
   * the viewport capped at `--shell-max-width` (1600px) with padding on all
   * sides; the editor wants the whole viewport for its outline | body | settings
   * columns, so it gets a bare `<main>` instead.
   *
   * Matched by SHAPE — exactly one segment after `/studio/content/` — rather than
   * by prefix, so the LIST (`/studio/content`) and the version history
   * (`/studio/content/<id>/versions`) keep the normal shell. The plan's exception
   * is one page, not a whole section.
   */
  const isEditorRoute = /^\/studio\/content\/[^/]+$/.test(location.pathname);

  return (
    <div className="flex min-h-full flex-col bg-background">
      {/* First tab stop on every route — the header is ~10 stops long. */}
      <a
        href="#main"
        className="focus-ring sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-menu focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        跳到主要内容
      </a>

      {/*
       * 2026-11-10 (layout audit §2): the header box height IS
       * `--shell-header-height`, not "whatever the tallest control happens to
       * be". Everything anchored to the token (ReadingToolbar, the series
       * sticky toolbar, the editor action row, CanvasFrame) assumes the header
       * ends at exactly that offset. A fixed box height plus a centred,
       * full-height row makes `header.bottom === token` true at every root
       * step: 1910 → 72px, 1528 → 68px, 390 → 64px (guest and auth alike).
       * Internal controls stay shorter than the box (tallest: 44px menu
       * trigger, 40px search and 创作), so nothing is clipped.
       */}
      {/*
       * Layer: the header keeps `z-header` (30) unconditionally. While the
       * mobile drawer is open, `ui/sheet`'s overlay AND content are both
       * `z-drawer` (100), so by the ladder the dimmer covers the header. The
       * drawer therefore carries its own close button — see the layer note on
       * the mobile sheet below.
       */}
      {/*
       * 移动端实底（2026-12-22）：`bg-card/95` 依赖 `hsl(H S L / α)` 现代语法，
       * 部分手机内核（QQ/夸克系）不支持时整条声明被丢弃，顶栏变全透明——页面
       * 大标题从顶栏后面直接透出来（用户截图：星语与「粉丝」叠字）。移动端改
       * 实底 `bg-card`；md 起恢复半透明 + 毛玻璃，透出的只是模糊底色。
       */}
      <header className="sticky top-0 z-header h-[var(--shell-header-height)] border-b border-border/70 bg-card md:bg-card/90 md:backdrop-blur-md">
        <div className="content-shell flex h-full items-center gap-2 sm:gap-4">
          <Link
            to="/"
            className="focus-ring flex shrink-0 items-center gap-2 rounded-md text-[length:var(--type-h3)] font-bold tracking-tight text-primary"
          >
            <span className="grid h-6 w-6 place-items-center rounded-md bg-accent/15" aria-hidden>
              <span className="h-2 w-2 rounded-full bg-accent" />
            </span>
            星语
          </Link>

          {/*
           * 桌面导航从 lg（1024px）展开。768–1023 保留标志、搜索框和汉堡菜单。
           */}
          <nav aria-label="主导航" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.active(location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-ring flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-surface-sunken font-semibold text-foreground shadow-[inset_0_-2px_0_0_hsl(var(--primary))]"
                      : "font-medium text-muted-foreground hover:bg-surface-sunken hover:text-foreground",
                  )}
                >
                  <Icon className="hidden h-4 w-4 lg:block" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* 搜索从 md（768px）起显示；更窄时放进汉堡菜单。 */}
          <SearchForm className="mx-auto hidden min-w-0 w-[clamp(240px,35vw,480px)] max-w-[480px] flex-1 md:block" />

          <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
            <Button variant="accent" className="hidden h-10 px-3 sm:inline-flex" asChild>
              <Link to="/studio" aria-label="创作">
                <PenLine className="h-4 w-4" aria-hidden />
                <span>创作</span>
              </Link>
            </Button>

            {isAuthenticated ? (
              <div className="flex items-center gap-1 sm:gap-3">
                {/* Bell opens a 328px card. Icon only: a visible label would
                    change textContent, which the shell test pins as empty. */}
                <NotificationBell unread={unread} />

                <MessageMenu />

                {/* The user entry is a MENU, not a row of links — the prototype's 用户菜单.
                    Every destination it holds lives in UserMenu, which is their ONLY entry
                    point; read the note there before removing anything. */}
                <UserMenu
                  username={myProfile?.username ?? user?.username ?? "我的主页"}
                  displayName={myProfile?.displayName ?? undefined}
                  avatarUrl={myProfile?.avatar}
                  onLogout={() => void logout()}
                />
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* 登录 stays visible on phones: burying it behind the nav
                    disclosure costs a tap on the one action a guest most often
                    wants, and the row still fits at 390px. */}
                <Link
                  to={buildLoginPath(`${location.pathname}${location.search}`)}
                  className="focus-ring rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-surface-sunken sm:px-3"
                >
                  登录
                </Link>
                {/* 注册 is the primary action for a guest; it used to be the
                    outlined one, which put the emphasis on the wrong control. */}
                <Link
                  to="/register"
                  className="focus-ring rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  注册
                </Link>
              </div>
            )}

            {/*
             * Mobile disclosure. Rendered last so it sits at the trailing edge,
             * and only under `lg` — above that the real nav is visible. While
             * open its icon flips to X for continuity, but the drawer's overlay
             * (`z-drawer`) covers the header, so the visible close control is
             * the X inside the sheet, not this trigger. Radix still restores
             * focus HERE after every close path (Esc / backdrop / sheet X /
             * link tap); a click on the dimmed trigger area lands on the
             * overlay and closes too.
             *
             * The `Sheet` root is rendered HERE, at the trigger, so this file
             * does not have to wrap the whole header: the root emits no DOM and
             * the content is portalled to <body> — out of the header's
             * `backdrop-blur` containing block, which would otherwise position a
             * `fixed` panel against the header instead of the viewport.
             */}
            <Sheet open={navOpen} onOpenChange={setNavOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label={navOpen ? "关闭导航菜单" : "打开导航菜单"}
                  className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-surface-sunken lg:hidden"
                >
                  {navOpen ? (
                    <X className="h-5 w-5" aria-hidden />
                  ) : (
                    <Menu className="h-5 w-5" aria-hidden />
                  )}
                </button>
              </SheetTrigger>

              {/*
               * Mobile navigation sheet — `components/ui/sheet.tsx` (Radix
               * Dialog) instead of the previous hand-written panel.
               *
               * What Radix now owns (the 2026-11-10 audit §5 items):
               * Esc dismissal, backdrop dismissal, body scroll lock, a focus
               * trap, dialog semantics (`role="dialog" aria-modal`) and focus
               * return to the hamburger. Nothing below re-implements any of it.
               *
               * `side="top"` keeps the previous visual: a full-width panel
               * dropping from under the fixed-height header, its inner
               * `content-shell` aligned with the header's 90% / 1600px edges
               * (three vertical edges line up at every width).
               *
               * Layer note — `ui/sheet` is on the semantic ladder now: overlay
               * and content are BOTH `z-drawer` (100). That is above the
               * header (30) and every modal (80), below toast (200); the
               * dimmer therefore covers the header by contract, which is why
               * the hamburger can no longer double as the visible close
               * control. The explicit 44×44 X below is that control. Esc,
               * backdrop press and the X all close; Radix returns focus to the
               * hamburger trigger afterwards.
               *
               * `ui/sheet`'s own built-in close button stays hidden
               * (`[&>button]:hidden`, direct child only) — the explicit X below
               * lives one level deeper so it survives that rule; two X's in
               * the same corner would just stack.
               *
               * Search sits above the destinations (the drawer carries its own
               * search field, h-11 for a touch target). Focus still lands on the
               * first nav link, so opening the menu does not raise the on-screen
               * keyboard.
               */}
              <SheetContent
                ref={navContentRef}
                side="top"
                aria-describedby={undefined}
                onOpenAutoFocus={(event) => {
                  const first = navContentRef.current?.querySelector<HTMLElement>("nav a[href]");
                  if (!first) return;
                  event.preventDefault();
                  first.focus();
                }}
                className="top-[var(--shell-header-height)] z-drawer max-h-[calc(100dvh-var(--shell-header-height))] overflow-y-auto overscroll-contain border-b border-border/70 bg-card p-0 shadow-lg lg:hidden [&>button]:hidden"
              >
                <SheetTitle className="sr-only">导航菜单</SheetTitle>
                <div className="content-shell relative pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                  {/*
                   * 移动端搜索与关闭按钮同行排布，避免绝对定位的关闭按钮盖住搜索框右侧。
                   */}
                  <div className="flex items-center gap-2">
                    <SearchForm
                      className="min-w-0 flex-1"
                      inputClassName="h-11"
                      onSubmitted={() => setNavOpen(false)}
                    />
                    <button
                      type="button"
                      aria-label="关闭导航"
                      onClick={() => setNavOpen(false)}
                      className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground"
                    >
                      <X className="h-5 w-5" aria-hidden />
                    </button>
                  </div>

                  <nav aria-label="移动端导航" className="mt-5 space-y-2">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = item.active(location.pathname);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setNavOpen(false)}
                          className={cn(
                            "focus-ring flex h-11 items-center gap-3 rounded-lg px-4 text-base transition-colors",
                            active
                              ? "bg-surface-sunken font-semibold text-foreground"
                              : "font-medium text-muted-foreground hover:bg-surface-sunken hover:text-foreground",
                          )}
                        >
                          <Icon className="h-5 w-5 shrink-0" aria-hidden />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </nav>

                  <div className="mt-6">
                    <Button variant="accent" size="lg" className="w-full" asChild>
                      <Link to="/studio" onClick={() => setNavOpen(false)}>
                        <PenLine className="h-5 w-5" aria-hidden />
                        创作
                      </Link>
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main id="main" className={cn("flex-1", !isEditorRoute && "content-shell")}>
        {/* P1-1: the single Suspense boundary for every lazy route page.
            It sits INSIDE the shell so the header (nav, search, unread badges)
            and the footer stay mounted while a route chunk downloads — a
            root-level boundary would blank the whole app on first navigation. */}
        {/*
          Page-level boundary, INSIDE the shell.

          A page that throws loses only its own content — the header, the nav,
          the unread badges and the footer stay mounted and usable, so the reader
          can simply navigate somewhere else. Before this existed there was no
          boundary anywhere in the app and a render throw blanked the whole tree.

          `resetKey` is the current path: leaving a crashed page clears the
          error instead of carrying it to the next route.
        */}
        <PageErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<PageState kind="loading" />}>
            {/*
              Route entrance animation (docs/design-system/前端Layout设计方案.md §6.2).

              `key` is the pathname, not `location.key`: the animation should mark
              "you are on a different page now", so a search-param change on the
              same page (?page=2, a filter) must not replay it. Re-mounting is not
              an extra cost — a pathname change already swaps the component Outlet
              renders; the key only makes that explicit.

              It sits INSIDE Suspense on purpose. When a route chunk still has to
              download, React renders the fallback without mounting these children,
              so the animation lands on the frame the real content appears rather
              than on the loading placeholder.
            */}
            <div key={location.pathname} className="animate-page-enter">
              <Outlet />
            </div>
          </Suspense>
        </PageErrorBoundary>
      </main>

      {/*
       * The editor is the one route whose page already claims the viewport under
       * the header (`min-height: calc(100dvh - var(--shell-header-height))` in
       * editor-workspace.module.css). The header above is in normal flow, so a
       * footer after it makes the document `100dvh + footer` and the page itself
       * scrolls. That scroll slides the tool rail and the in-canvas format bar
       * under the sticky header while the tracks are already scrolling on their
       * own. Community routes keep this footer; the editor route simply has none.
       */}
      {isEditorRoute ? null : (
        <footer className="border-t border-border/70">
          {/*
           * 2026-12-22 移动端页脚整理：窄屏不再让品牌、链接、备案号挤在同一行里
           * 随机换行（用户截图实测：推荐反馈孤行、间距不匀）。移动端三行纵排——
           * 品牌行 / 链接行 / 备案行，全部左对齐、行距统一；`sm:` 起恢复原来的
           * 单行水平布局（nav 用 `sm:contents` 交出盒子，链接回到外层 flex）。
           */}
          <div className="content-shell flex flex-col gap-y-3 py-5 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
            <span className="flex items-center gap-1.5 font-medium text-foreground-soft">
              <span className="h-1 w-1 rounded-full bg-accent" aria-hidden />
              星语
            </span>
            <nav aria-label="站点信息" className="flex flex-wrap gap-x-4 gap-y-2 sm:contents">
              <Link to="/announcements" className="transition-colors hover:text-accent-strong">
                公告
              </Link>
              {/* Phase 2I-4: the events square is public and guest-readable, so its
                entry point belongs in the footer rather than the seven-item main
                nav (which MASTER.md fixes and 2H already stretched to include
                此刻). Without this, /events would have no entry point at all. */}
              <Link to="/events" className="transition-colors hover:text-accent-strong">
                社区活动
              </Link>
              {/* Phase 2K-1: /creators is guest-readable too (every underlying call
                is public), so it shares the footer slot with /events rather than
                taking a main-nav item. */}
              <Link to="/creators" className="transition-colors hover:text-accent-strong">
                探索创作者
              </Link>
              <Link to="/guide" className="transition-colors hover:text-accent-strong">
                指南
              </Link>
              <Link to="/rules" className="transition-colors hover:text-accent-strong">
                社区规则
              </Link>
              {/* Phase 3F: 推荐反馈. Like the other contact-the-team surfaces it
                lives in the footer, not the main nav — it is an occasional
                action, and the route is behind RequireAuth anyway. */}
              <Link
                to="/feedback/recommendations"
                className="transition-colors hover:text-accent-strong"
              >
                推荐反馈
              </Link>
            </nav>
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noreferrer noopener"
              className="transition-colors hover:text-accent-strong"
            >
              浙ICP备2026115896号
            </a>
          </div>
        </footer>
      )}

      {/* The floating notification stack. Fixed-position, so DOM order does not
          affect where it renders — it sits last so the live region is the final
          thing in the tree, which is where assistive tech expects it. */}
      <NotificationToaster />
    </div>
  );
}
