import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { Heart, MessageSquare } from "lucide-react";
import { momentsApi } from "@/api/moments/moments.api";
import { FEED_LIMIT, momentAuthorLabel, type MomentView } from "@/api/moments/moments.types";
import { interactionsApi } from "@/api/interactions/interactions.api";
import { ApiError } from "@/api/client";
import { ArchetypeFrame, FeedRow } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/auth.store";
import { buildLoginPath } from "@/features/auth/login-return-path";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { renderLinkifiedText } from "@/lib/linkify";
import { underlineTabClassName, underlineTabListClassName } from "@/components/ui/underline-tabs";
import "@/features/discover/discover.css";
import { MomentDetailPanel } from "@/features/moments/components/MomentDetailPanel";

type LoadState = "loading" | "error" | "ready";

export function MomentsPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<MomentView[]>([]);
  const [body, setBody] = useState("");
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  /* One id at a time: a second card's like is rejected while the first is in
     flight, which is the same duplicate-click guard ArticleInteractions uses. */
  const [pendingLikeId, setPendingLikeId] = useState<string | null>(null);
  const pendingRef = useRef(false);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run `active` guard. */
  const [reloadKey, setReloadKey] = useState(0);
  /*
   * 分栏阅读的选中态（2026-12-08，用户："左右分栏，左边就是目前的，右边就是
   * 单独显示星友点击的动态，然后下面是评论"）。null = 右栏显示占位卡。
   * 深链 /moments/:id 仍由 MomentDetailPage 承担（那页有所有者的编辑/删除）。
   */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"latest" | "hot">("latest");
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 1023px)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 1023px)");
    const onChange = (event: MediaQueryListEvent) => setIsCompactViewport(event.matches);
    setIsCompactViewport(mql.matches);
    mql.addEventListener?.("change", onChange);
    return () => mql.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    momentsApi
      .list(FEED_LIMIT)
      .then((data) => {
        if (!active) return;
        setItems(data);
        if (
          data.length > 0 &&
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(min-width: 1024px)").matches
        ) {
          setSelectedId((prev) => prev ?? data[0].id);
        }
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      setBodyError("请填写此刻正文");
      return;
    }
    if (pendingRef.current) return;
    pendingRef.current = true;
    setBodyError(null);
    setCreateError(null);
    try {
      const created = await momentsApi.create({ body: trimmed });
      /*
       * 分栏阅读：发布成功后不再跳详情页，右栏直接展开新动态；feed 静默刷新
       * （不置 loading，composer 保持可用）把新动态带上顶部。
       */
      setBody("");
      setSelectedId(created.id);
      momentsApi
        .list(FEED_LIMIT)
        .then((data) => setItems(data))
        .catch(() => undefined);
    } catch (error) {
      setCreateError(error instanceof ApiError ? error.problem.detail : "发布失败，请稍后重试。");
    } finally {
      pendingRef.current = false;
    }
  }

  function patchItem(id: string, patch: Partial<MomentView>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  /*
   * Like, on the feed.
   *
   * The counts arrive WITH the list (one batched query server-side), so opening
   * this page costs exactly one request more than it used to — nothing per card.
   * Only a click talks to the like endpoints.
   *
   * Rollback restores the SNAPSHOT (`moment.liked` / `moment.likeCount` as they
   * were when the click started) rather than subtracting one. The same
   * interleaving that forced ArticleInteractions to do it this way applies here:
   * a count that was `null` at click time is not the server's count.
   */
  async function toggleLike(moment: MomentView) {
    if (!isAuthenticated) return;
    if (pendingLikeId !== null) return; // duplicate-click guard
    const next = moment.liked !== true;
    const snapshot = { liked: moment.liked, likeCount: moment.likeCount };
    setPendingLikeId(moment.id);
    patchItem(moment.id, {
      liked: next,
      likeCount: Math.max(0, (moment.likeCount ?? 0) + (next ? 1 : -1)),
    });
    try {
      if (next) await interactionsApi.like("MOMENT", moment.id);
      else await interactionsApi.unlike("MOMENT", moment.id);
    } catch {
      patchItem(moment.id, snapshot);
    } finally {
      setPendingLikeId(null);
    }
  }

  const loginHref = buildLoginPath(`${location.pathname}${location.search}`);

  /*
   * SK2 画廊 · H 线 / D 紧 / R 齐（A §3 的 /moments 行）——2026-12-08 回归发现家族。
   *
   * 此前本页是裸 `ArchetypeFrame` + 可见的 `PageMasthead`（eyebrow MOMENTS），
   * 而发现 Tab 行把它列为第五个分类 Tab —— 结果点「动态」会从共享页首（吸顶
   * Tab 栏）跳进一个完全不同的页头，用户问："动态单独拎出来，直接脱离这里了？"
   * 系列广场、创作者页早就定下了家族模式：`DiscoverFrame`（sr-only h1 + 吸顶
   * Tab）套 `ArchetypeFrame`。本页照做：
   *
   *   页头      → `DiscoverFrame` 提供（sr-only 标题，视觉首块是 Tab 栏）；
   *   「我的动态」→ 挪进 `actions` 槽（Tab 行右端，与创作者页筛选条同位）；
   *   skeleton="SK2" / density="compact" / MOMENT_MEASURE 不变 —— 发布 dock 与
   *   发丝线行流原样保留，栏宽仍锁 46rem（`moment-measure.ts` 的理由不变）。
   *
   * loading / error 不再整页 early-return：壳常驻，Tab 栏在加载中也钉在原位。
   */
  const displayedItems =
    mode === "hot"
      ? [...items].sort(
          (a, b) =>
            (b.likeCount ?? 0) * 2 +
            (b.commentCount ?? 0) -
            ((a.likeCount ?? 0) * 2 + (a.commentCount ?? 0)),
        )
      : items;

  return (
    <div className="relative mx-auto -mt-6 w-full text-primary md:-mt-8">
      <div className="sr-only">
        <h1>此刻</h1>
        <p>分享此刻的想法，也看看社区正在发生什么。</p>
      </div>
      <div className="discover-tabs-bar">
        <div className="relative">
          <div role="tablist" aria-label="此刻视图" className={underlineTabListClassName}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "latest"}
              onClick={() => setMode("latest")}
              className={underlineTabClassName(mode === "latest")}
            >
              此刻
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "hot"}
              onClick={() => setMode("hot")}
              className={underlineTabClassName(mode === "hot")}
            >
              热议
            </button>
          </div>
          {isAuthenticated ? (
            <div className="mt-3 flex items-center pb-2.5 lg:absolute lg:right-0 lg:top-0 lg:mt-0 lg:py-2">
              <Link
                to="/me/moments"
                className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-caption font-medium text-foreground-soft transition-colors hover:border-accent-line hover:text-accent-strong"
              >
                我的此刻
              </Link>
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-6">
      <ArchetypeFrame
        skeleton="SK2"
        header="shell"
        density="compact"
      >
        {loadState === "loading" && <PageState kind="loading" />}
        {loadState === "error" && (
          <div className="section-gap">
            <PageState kind="error" />
            <div className="text-center">
              <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                重新加载
              </Button>
            </div>
          </div>
        )}
        {loadState === "ready" && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)] lg:items-start">
            <div className="flex min-w-0 flex-col gap-8">
      {isAuthenticated ? (
        /*
          Publish dock (P1), tightened in batch 07.
         *
         * The panel header is gone. It was a `bg-surface-sunken` strip carrying a
         * gold dot and the words 「发布 dock」 — 40px of chrome naming an internal
         * term the reader has no use for, and it made the composer read as the
         * heaviest surface on a page whose P0 is the feed underneath it. The
         * invitation now shares a baseline with the action instead.
         *
         * 批次 07（动态页）: the composer drops one step to
         * `bg-surface-sunken/40` instead of `bg-card`. Both used to be white
         * cards in a stack, so the thing you WRITE into and the things you
         * READ carried identical weight; the recessed surface puts the
         * composer behind the feed without turning it into a ghost.
         *
         * The label stays as `sr-only` so the textarea keeps its accessible name
         * (`getByLabelText("动态正文")`), and the button keeps its exact text —
         * both are pinned by moments-page.test.tsx.
         */
        <form
          onSubmit={(event) => void onCreate(event)}
          className="overflow-hidden rounded-card border border-border bg-card shadow-card transition-colors focus-within:border-accent-line"
        >
          <label className="block">
            <span className="sr-only">此刻正文</span>
            <textarea
              name="body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="分享此刻的想法…"
              className="min-h-24 w-full resize-none border-0 bg-transparent px-4 pt-3.5 pb-2 text-card leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
            />
          </label>

          {bodyError ? (
            <p role="alert" className="px-4 pb-2 text-meta text-destructive">
              {bodyError}
            </p>
          ) : null}
          {createError ? (
            <p role="alert" className="px-4 pb-2 text-meta text-destructive">
              {createError}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-surface-sunken/40 px-4 py-2.5">
            <span className="text-caption tabular-nums text-muted-foreground">
              {body.trim().length > 0 ? `${body.trim().length} 字` : null}
            </span>
            <Button type="submit" size="sm" className="rounded-full px-4">
              发布此刻
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-meta text-muted-foreground">
          <Link to="/login?returnTo=%2Fmoments" className="text-accent-strong hover:underline">
            发布此刻
          </Link>
          需要先登录。
        </p>
      )}

      {items.length === 0 ? (
        <PageState
          kind="empty"
          title="暂时还没有此刻"
          className="p-4 [&>svg]:mb-2 [&>svg]:h-12"
        />
      ) : (
        /*
          P0 — the feed，D=紧：每一条是**行**，不是卡。

          行制交给 `FeedRow`（发丝线分隔、无卡面、无逐项 padding 边框），页面只
          决定行里放什么：作者与时间、正文、以及互动行。

          THE ROW IS STILL NOT ONE BIG LINK：整行一个 `<Link>` 会让点赞按钮无处
          安放（按钮不能嵌在 a 里）。正文块是 role="link" 的可点块——分栏阅读后
          （2026-12-08）点击不再跳详情页，而是把这条此刻选进右栏（全文 + 评论
          就地展开）；正文里的裸 URL 由 renderLinkifiedText 变成真锚点——锚点
          stopPropagation，点链接不会误选中。

          时间仍是 COARSE AGE（`3 小时前`）并把精确时刻放进 `title` —— 19 字的
          `2026/10/28 22:03:59` 是行元信息里最宽的一样东西，而没有人读它的秒数。
        */
        <ul className="flex flex-col">
          {displayedItems.map((item) => (
            <FeedRow
              key={item.id}
              onClick={() => setSelectedId(item.id)}
              className={cn(
                "cursor-pointer rounded-card border px-4 transition-colors",
                selectedId === item.id
                  ? "border-accent-line/70 bg-accent-soft/45 shadow-[inset_3px_0_0_0_hsl(var(--accent-strong))]"
                  : "border-transparent hover:bg-surface-sunken/45",
              )}
              meta={
                <time
                  dateTime={item.createdAt}
                  title={formatDateTime(item.createdAt) ?? undefined}
                >
                  {formatRelativeTime(item.createdAt) ?? item.createdAt}
                </time>
              }
            >
              {/*
                作者块：有 username 就指向作者主页（以前指向这条此刻自己，
                等于一个链接两个去处）；公开流拿不到 username 时退化为纯文本。
              */}
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-caption font-semibold text-foreground-soft ring-1 ring-border/70"
                >
                  {momentAuthorLabel(item).slice(0, 1).toUpperCase()}
                </span>
                {item.authorUsername ? (
                  <Link
                    to={`/u/${item.authorUsername}`}
                    onClick={(event) => event.stopPropagation()}
                    className="focus-ring inline-block rounded-sm"
                  >
                    <span className="text-meta font-medium text-foreground-soft transition-colors hover:text-accent-strong">
                      {momentAuthorLabel(item)}
                    </span>
                  </Link>
                ) : (
                  <span className="text-meta font-medium text-foreground-soft">
                    {momentAuthorLabel(item)}
                  </span>
                )}
              </div>
              <div
                role="link"
                tabIndex={0}
                onClick={() => setSelectedId(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedId(item.id);
                  }
                }}
                className="focus-ring mt-1 block cursor-pointer rounded-sm"
              >
                <span className="block whitespace-pre-wrap break-words text-card leading-7 text-primary">
                  {renderLinkifiedText(item.body)}
                </span>
              </div>

              {/*
                The action row. `liked` is nullable, and null means guest — the
                server sends it only when a session was present. A guest
                therefore gets a LOGIN LINK labelled with the same count.

                纯数字（2026-12-08，用户："把这个点赞评论的文字直接改成数字吧"）：
                「♡ 点赞 / 评论」字样换成「♡ 0 / 💬 N」。min-w-12 兜一位数→两位数
                的宽度跳变，状态翻转零位移。
              */}
              <div className="mt-2 flex items-center gap-4 text-meta text-muted-foreground">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void toggleLike(item);
                    }}
                    disabled={pendingLikeId === item.id}
                    aria-pressed={item.liked === true}
                    aria-label={`${item.likeCount ?? 0} 次点赞`}
                    className={cn(
                      "focus-ring inline-flex min-w-12 items-center gap-1.5 rounded-sm transition-colors disabled:opacity-50",
                      item.liked ? "text-accent-strong" : "hover:text-foreground",
                    )}
                  >
                    <Heart className={cn("h-4 w-4", item.liked && "fill-current")} aria-hidden />
                    <span className="tabular-nums">{item.likeCount ?? 0}</span>
                  </button>
                ) : (
                  <Link
                    to={loginHref}
                    onClick={(event) => event.stopPropagation()}
                    className="focus-ring inline-flex min-w-12 items-center gap-1.5 rounded-sm transition-colors hover:text-foreground"
                    aria-label={`${item.likeCount ?? 0} 次点赞，登录后可以点赞`}
                    title="登录后点赞"
                  >
                    <Heart className="h-4 w-4" aria-hidden />
                    <span className="tabular-nums">{item.likeCount ?? 0}</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedId(item.id);
                  }}
                  aria-label={`${item.commentCount ?? 0} 条评论`}
                  className="focus-ring inline-flex min-w-12 items-center gap-1.5 rounded-sm transition-colors hover:text-foreground"
                >
                  <MessageSquare className="h-4 w-4" aria-hidden />
                  <span className="tabular-nums">{item.commentCount ?? 0}</span>
                </button>
              </div>
            </FeedRow>
          ))}
        </ul>
      )}
            </div>
            {!isCompactViewport ? (
              <aside
                className={cn(
                  "min-w-0",
                  /*
                   * 吸顶（2026-12-09）：贴住吸顶 Tab 栏下沿，上方留 10px 呼吸缝
                   * （用户："右列保持吸顶" → "在上方保持原来的间距" → "留10px吧"，
                   * 从整段 mt-8 收窄到 10px）。calc = header(4rem) + Tab 行高
                   * (2.6875rem) + 10px。max-h + 内部滚动兜「评论区长过视口」的
                   * 动态：面板钉住时，底部评论仍然可达。
                   */
                  "lg:sticky lg:top-[calc(var(--shell-header-height)+2.6875rem+10px)] lg:max-h-[calc(100vh-var(--shell-header-height)-2.6875rem-10px)] lg:overflow-y-auto lg:self-start",
                )}
              >
                <MomentDetailPanel momentId={selectedId} onMomentPatch={patchItem} />
              </aside>
            ) : (
              <Dialog
                open={Boolean(selectedId)}
                onOpenChange={(open) => {
                  if (!open) setSelectedId(null);
                }}
              >
                <DialogContent
                  aria-describedby={undefined}
                  className="max-w-xl p-0"
                  hideClose
                >
                  <DialogTitle className="sr-only">此刻详情</DialogTitle>
                  <MomentDetailPanel
                    momentId={selectedId}
                    onMomentPatch={patchItem}
                    onClose={() => setSelectedId(null)}
                  />
                </DialogContent>
              </Dialog>
            )}
          </div>
        )}
      </ArchetypeFrame>
      </div>
    </div>
  );
}
