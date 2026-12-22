import { Suspense } from "react";
import { Link, Outlet } from "react-router-dom";
import { PageState } from "@/components/shared/PageState";
import { cn } from "@/lib/cn";

/**
 * Centered layout for auth screens.
 *
 * WIDTH VARIANTS (2026-10-03)
 * ---------------------------
 * The layout used to hard-code `max-w-md` for every auth page. That is right for
 * a form — a single column of controls gains nothing from more width, it just
 * grows margins — but it makes a two-column screen impossible: `/register` wants
 * a form beside a "what you get" panel, and 448px cannot hold both.
 *
 * So the width is a variant rather than a constant, and the ROUTE TABLE picks it:
 *
 *   narrow (default)  login, forgot/reset password, verify-email,
 *                     pending-audit, force-change-password — all single-column
 *   wide              register — form plus the reason to fill it in
 *
 * It is deliberately NOT a global widening. Every page that has no use for the
 * extra width keeps the narrow column, so the change is visible only where it
 * earns its place.
 *
 * Note the two `<AuthLayout />` route groups in router/routes.tsx: the variant is
 * declared per group, which is why this is a prop and not something the layout
 * infers. The layout cannot infer it — the app mounts `<Routes>` declaratively
 * inside a splat route, so `useMatches()` sees only that one splat match and
 * cannot report which child auth page is active.
 *
 * P1-1: same Suspense boundary as AppLayout — every auth page is `lazy()` too,
 * so the shared header stays mounted while the page chunk downloads.
 *
 * 分隔线（2026-10-13，批次 08）：品牌条与页面之间的线取 `border-border/70`。
 * 这是布局 chrome 的房屋值 —— `AppLayout` 的 header、移动端 sheet、footer 三处
 * 都是 `/70`。此前这里写全量 `border-border`，是 chrome 里唯一的例外，没有理由，
 * 只是没跟上。内容区的分隔线（`SettingsNav` 的移动端横条等）仍是全量，不动。
 */
export type AuthLayoutWidth = "narrow" | "wide";

const WIDTH_CLASS: Record<AuthLayoutWidth, string> = {
  narrow: "max-w-md",
  wide: "max-w-4xl",
};

export function AuthLayout({ width = "narrow" }: { width?: AuthLayoutWidth }) {
  return (
    <div className="relative flex min-h-full flex-col bg-background">
      {/*
       * 认证页的底：两层纯 CSS 装饰，不引入任何图片。
       *   1) 顶部一团 accent-soft 径向光晕，让白卡有"被照亮"的落点；
       *   2) 一层 1px 点阵（在 24px 网格上），用 mask 只留在上半屏 —— 太满会像
       *      格子纸，收到首屏顶部就只留下"夜空"的暗示。
       * 都是 aria-hidden + pointer-events-none，读屏与点击都不受影响。
       */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[440px] bg-[radial-gradient(75%_65%_at_50%_-15%,hsl(var(--accent-soft))_0%,transparent_72%)]" />
        <div className="absolute inset-x-0 top-0 h-[520px] opacity-60 [background-image:radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(65%_70%_at_50%_0%,black,transparent)]" />
      </div>

      <header className="relative z-10 border-b border-border/60 bg-background/70 backdrop-blur">
        <div className="content-shell flex items-center gap-2 py-3">
          <span
            aria-hidden
            className="grid h-6 w-6 place-items-center rounded-full bg-accent-soft text-[11px] text-accent-strong ring-1 ring-accent-line/60"
          >
            ✦
          </span>
          <Link to="/" className="text-[length:var(--type-h3)] font-semibold text-primary">
            星语
          </Link>
        </div>
      </header>

      {/*
       * 手机上从上往下排（`items-start` + 一点上边距），桌面才居中：把 565px 的
       * 表单在 844px 里垂直居中，会先给读者 200px 空白再给表单——移动端首屏的
       * 每一像素都该用来回答问题。
       */}
      <main className="content-shell relative z-10 flex flex-1 items-start justify-center pt-6 pb-10 md:items-center md:py-12">
        <div className={cn("w-full", WIDTH_CLASS[width])}>
          <Suspense fallback={<PageState kind="loading" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <footer className="relative z-10 pb-4 text-center text-xs text-muted-foreground">
        <a
          href="https://beian.miit.gov.cn/"
          target="_blank"
          rel="noreferrer noopener"
          className="transition-colors hover:text-accent-strong"
        >
          浙ICP备2026115896号
        </a>
      </footer>
    </div>
  );
}
