import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError } from "@/api/client";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type {
  GalaxyCreationApplication,
  GalaxyCreationEligibility,
  GalaxyInvite,
  GalaxySummary,
} from "@/api/galaxies/galaxies.types";
import { ArchetypeFrame } from "@/components/layout";
import { PageHero } from "@/components/shared/PageHero";
import { PageMasthead } from "@/components/shared/PageMasthead";
import { PageSection } from "@/components/shared/PageSection";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GalaxyVisual } from "@/components/visual/GalaxyVisual";
import { useAuth } from "@/features/auth/auth.store";
import { cn } from "@/lib/cn";
import { staggerDelay } from "@/lib/stagger";
import { GalaxyTabs, type GalaxyTab } from "../components/GalaxyTabs";
import { GalaxyTile } from "../components/GalaxyTile";
import "@/features/discover/discover.css";

type PublicLoadState = "loading" | "error" | "ready";
type MineLoadState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; items: GalaxySummary[] };

function GalaxyGrid({
  items,
  variant,
  className,
  featured = false,
  animate = false,
}: {
  items: GalaxySummary[];
  variant: "mine" | "official" | "community";
  className?: string;
  featured?: boolean;
  animate?: boolean;
}) {
  return (
    <ul className={cn("grid list-none gap-[var(--density-grid-gap)] p-0", className)}>
      {items.map((item, index) => (
        <li
          key={item.id}
          className={cn("min-w-0", animate && "animate-rise-in")}
          /* Inline, not a utility class: `animate-rise-in` is the `animation`
             shorthand and would reset `animation-delay` to 0 (see tailwind.config.ts). */
          style={animate ? { animationDelay: staggerDelay(index) } : undefined}
        >
          <GalaxyTile galaxy={item} variant={variant} featured={featured} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Joined galaxies as a horizontal strip of compact chips (设计方案 §3.4 第 1 行：
 * 「横向 3~5 个快捷进入」).
 */

/*
 * Galaxy plaza.
 *
 * The plaza keeps the shared PageHero primitive, but the galaxy mark stays a
 * quiet masthead rather than becoming a full-width scene. The directory is the
 * first substantial thing below it; product education stays at the page foot.
 *
 * 2026-10-13 (批次 03) — 三处结构改动：
 *
 *   1. 搜索移出 `PageHero.actions`，成为独立的一行 P1。它原本挂在横幅内部，
 *      和标题、描述共用一张卡，于是「过滤整个列表」这个动作读起来像横幅的
 *      附属说明。移出后它有了自己的宽度，也恢复了横幅的完整内边距。
 *      位置在「我的星系」之上是有意的：搜索时「我的星系」整块隐藏，搜索框
 *      若在其下方就会随之上移一格；放在上方则原地不动。
 *   2. 「我的星系」由网格卡片改成横向 chips（见 MineStrip）。
 *   3. 教学区由「标题 + lede + 三张卡 + 尾注」压成两行文本。它现在是页脚
 *      的一段说明，不再是和星系网格争夺视线的第四个区块。
 */
export function GalaxyListPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: GalaxyTab = searchParams.get("tab") === "mine" ? "mine" : "explore";
  const selectTab = (next: GalaxyTab) => {
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous);
        if (next === "mine") params.set("tab", "mine");
        else params.delete("tab");
        return params;
      },
      { replace: true },
    );
  };
  const [publicState, setPublicState] = useState<PublicLoadState>("loading");
  const [items, setItems] = useState<GalaxySummary[]>([]);
  const [mineState, setMineState] = useState<MineLoadState>({ kind: "idle" });
  const [pendingInvites, setPendingInvites] = useState<GalaxyInvite[]>([]);
  const [invitePendingId, setInvitePendingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [eligibility, setEligibility] = useState<GalaxyCreationEligibility | null>(null);
  const [myApplications, setMyApplications] = useState<GalaxyCreationApplication[]>([]);
  const [appName, setAppName] = useState("");
  const [appSlug, setAppSlug] = useState("");
  const [appDescription, setAppDescription] = useState("");
  const [appJoinMode, setAppJoinMode] = useState<"OPEN" | "APPROVAL">("OPEN");
  const [appReason, setAppReason] = useState("");
  const [appSubmitting, setAppSubmitting] = useState(false);
  const [appFeedback, setAppFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [keyword, setKeyword] = useState("");
  /* Bumping the key replays the load effects — the retry mechanism for the
     error branch below. The effects keep their per-run `active` guards. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    galaxiesApi
      .list()
      .then((data) => {
        if (!active) return;
        setItems(data);
        setPublicState("ready");
      })
      .catch(() => {
        if (active) setPublicState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!isAuthenticated) {
      setMineState({ kind: "idle" });
      setPendingInvites([]);
      return;
    }

    let active = true;
    setMineState({ kind: "loading" });
    galaxiesApi
      .listMine()
      .then((mine) => {
        if (active) setMineState({ kind: "ready", items: mine });
      })
      .catch(() => {
        if (active) setMineState({ kind: "error" });
      });
    galaxiesApi
      .listMyPendingInvites()
      .then((rows) => {
        if (active) setPendingInvites(rows);
      })
      .catch(() => {
        /* 邀请列表失败不阻塞主列表 */
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, reloadKey]);

  function openCreateDialog() {
    setCreateOpen(true);
    setAppFeedback(null);
    galaxiesApi
      .getCreationEligibility()
      .then((data) => setEligibility(data))
      .catch(() => setEligibility(null));
    galaxiesApi
      .listMyCreationApplications()
      .then((rows) => setMyApplications(rows))
      .catch(() => {});
  }

  async function handleAcceptInvite(inviteId: string) {
    setInvitePendingId(inviteId);
    try {
      await galaxiesApi.acceptInvite(inviteId);
      setPendingInvites((prev) => prev.filter((item) => item.id !== inviteId));
      setReloadKey((k) => k + 1);
    } finally {
      setInvitePendingId(null);
    }
  }

  async function handleDeclineInvite(inviteId: string) {
    setInvitePendingId(inviteId);
    try {
      await galaxiesApi.declineInvite(inviteId);
      setPendingInvites((prev) => prev.filter((item) => item.id !== inviteId));
    } finally {
      setInvitePendingId(null);
    }
  }

  async function handleSubmitApplication(event: React.FormEvent) {
    event.preventDefault();
    setAppSubmitting(true);
    setAppFeedback(null);
    try {
      const created = await galaxiesApi.submitCreationApplication({
        name: appName.trim(),
        slug: appSlug.trim().toLowerCase(),
        description: appDescription.trim() || null,
        joinMode: appJoinMode,
        reason: appReason.trim(),
      });
      setMyApplications((prev) => [created, ...prev]);
      setAppName("");
      setAppSlug("");
      setAppDescription("");
      setAppReason("");
      setAppFeedback({ kind: "ok", text: "建系申请已提交，等待平台审核。" });
    } catch (err) {
      setAppFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.problem.detail : "提交失败，请检查填写内容。",
      });
    } finally {
      setAppSubmitting(false);
    }
  }

  const visible = useMemo(() => {
    const trimmed = keyword.trim();
    if (!trimmed) return items;
    const normalized = trimmed.toLowerCase();
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(normalized) ||
        item.slug.toLowerCase().includes(normalized) ||
        (item.description ?? "").toLowerCase().includes(normalized),
    );
  }, [items, keyword]);

  const searching = keyword.trim().length > 0;
  const officialGalaxies = items.filter((item) => item.official);
  const communityGalaxies = items.filter((item) => !item.official);

  if (publicState === "loading") return <PageState kind="loading" />;
  if (publicState === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }

  /*
   * SK2 画廊 · H 幅 / D 松 / R 齐（2026-12-07 从 R 出改来）。
   *
   *   skeleton="SK2"    → 画廊原型：等权卡格、卡即链接；页面不再手写整页栅格。
   *   header="banner"   → H=幅：`PageHero` 有面横幅（eyebrow + 标题 + 一句话）。
   *   density="loose"   → D=松：每张星系卡独立成面、首屏 ≤3 块。卡格间距走
   *                       `--density-grid-gap`，密度因此只有一处定义。
   *   R=齐             → 2026-12-07 去掉 BleedBand：游客态 PageHero 直接坐在内容列，
   *                       与搜索行、星系卡格、教学段同宽同边。此前那层淡灰底 + orbit
   *                       轨道细线是装饰，不承载信息，横幅自带边框已足够独立。
   *                       登录态仍是 `header="line"` 的 PageMasthead，不受影响。
   *
   * 与同为 SK2 的 EventsPage 的区别不靠颜色：本页每张卡是**独立卡面**且带「成员数」
   * （`GalaxyTile.tsx:119-122`），活动页是发丝线行 + 右轨日历。
   * 与 TopicsPage / DiscoverPage 的区别靠带下构图：本页横幅下是「搜索+页签工具行 +
   * 我的 chips + 官方旗舰/探索」。
   */
  return (
    <ArchetypeFrame
      skeleton="SK2"
      header={isAuthenticated ? "line" : "banner"}
      density="loose"
      className={isAuthenticated ? "-mt-6 md:-mt-8" : undefined}
      headerSlot={
        <div className={cn("flex flex-col gap-4", isAuthenticated && "discover-tabs-bar")}>
          {isAuthenticated ? (
            <div className="sr-only">
              <PageMasthead title="星系" description="找到长期关注同一方向的人。" />
            </div>
          ) : (
            <PageHero
              eyebrow="GALAXIES"
              title="星系"
              description="找到长期关注同一方向的人。"
              illustration={
                <GalaxyVisual
                  stableKey="galaxy-plaza-masthead"
                  variant="masthead"
                  className="h-20 w-28"
                />
              }
            />
          )}
          <div
            data-testid="galaxy-plaza-tools"
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-6 gap-y-3",
              isAuthenticated && "py-1",
            )}
          >
            <div className="min-w-0 flex-1">
              <GalaxyTabs value={tab} onChange={selectTab} />
            </div>
            <div className="flex w-full items-center gap-3 sm:w-auto">
              <label className="relative block w-full min-w-0 sm:w-72">
                <span className="sr-only">搜索星系</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70"
                  aria-hidden
                />
                <input
                  type="search"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="搜索星系名称"
                  aria-label="搜索星系"
                  className="focus-ring h-9 w-full rounded-lg border border-input bg-surface-sunken/60 pl-9 pr-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 focus-visible:border-accent-line focus-visible:bg-card"
                />
              </label>
              {searching ? (
                <p role="status" className="shrink-0 text-meta tabular-nums text-muted-foreground">
                  找到 {visible.length} 个星系
                </p>
              ) : null}
              {isAuthenticated ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={openCreateDialog}
                >
                  申请创建星系
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      }
    >
      {searching ? (
        <PageSection
          id="galaxy-search-results"
          title="搜索结果"
          count={visible.length}
          action={
            <button
              type="button"
              onClick={() => setKeyword("")}
              className="focus-ring rounded-sm text-meta text-muted-foreground transition-colors hover:text-accent-strong"
            >
              清除搜索
            </button>
          }
        >
          {visible.length > 0 ? (
            <GalaxyGrid
              items={visible}
              variant="community"
              className="sm:grid-cols-2 lg:grid-cols-3"
              animate
            />
          ) : (
            <p
              role="status"
              className="rounded-xl border border-dashed border-border bg-card/60 px-4 py-8 text-center text-meta text-muted-foreground"
            >
              没有匹配的星系
            </p>
          )}
        </PageSection>
      ) : tab === "mine" ? (
        <div id="galaxy-tabpanel-mine" role="tabpanel" aria-labelledby="galaxy-tab-mine">
          {!isAuthenticated ? (
            <div className="flex flex-wrap items-center gap-3 py-6">
              <p role="status" className="text-meta text-muted-foreground">
                登录后查看你加入的星系。
              </p>
              <Link
                to="/login?returnTo=%2Fgalaxies%3Ftab%3Dmine"
                className="focus-ring inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-xs font-medium text-primary transition-colors hover:border-accent-line hover:text-accent-strong"
              >
                去登录
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {pendingInvites.length > 0 ? (
                <PageSection id="my-galaxy-invites" title="待处理的星系邀请" count={pendingInvites.length}>
                  <ul className="divide-y divide-border rounded-card border border-border/70 bg-card">
                    {pendingInvites.map((invite) => (
                      <li
                        key={invite.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-primary">
                            {invite.galaxyName ?? "星系"}
                          </p>
                          <p className="mt-0.5 text-meta text-muted-foreground">
                            邀请人：{invite.inviterDisplayName || invite.inviterUsername || "星系管理员"}
                            {invite.note ? ` · ${invite.note}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={invitePendingId === invite.id}
                            onClick={() => void handleAcceptInvite(invite.id)}
                          >
                            接受加入
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={invitePendingId === invite.id}
                            onClick={() => void handleDeclineInvite(invite.id)}
                          >
                            拒绝
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </PageSection>
              ) : null}
            <PageSection
              id="my-galaxies"
              title="我的星系"
              count={mineState.kind === "ready" ? mineState.items.length : undefined}
              action={
                mineState.kind === "ready" && mineState.items.length > 0 ? (
                  <Link
                    to="/me/galaxies"
                    className="focus-ring rounded-sm text-meta text-muted-foreground transition-colors hover:text-accent-strong"
                  >
                    查看全部 →
                  </Link>
                ) : undefined
              }
            >
              {mineState.kind === "loading" ? (
                <p role="status" className="py-1 text-meta text-muted-foreground">
                  正在加载你加入的星系…
                </p>
              ) : null}
              {mineState.kind === "error" ? (
                <p role="alert" className="py-1 text-meta text-muted-foreground">
                  暂时无法读取你加入的星系，仍可继续浏览其他星系。
                </p>
              ) : null}
              {mineState.kind === "ready" && mineState.items.length === 0 ? (
                <div className="flex flex-wrap items-center gap-3 py-1">
                  <p role="status" className="text-meta text-muted-foreground">
                    你还没有加入星系，去探索星系看看吧。
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => selectTab("explore")}
                  >
                    探索星系
                  </Button>
                </div>
              ) : null}
              {mineState.kind === "ready" && mineState.items.length > 0 ? (
                <GalaxyGrid
                  items={mineState.items}
                  variant="mine"
                  className="sm:grid-cols-2 lg:grid-cols-3"
                  animate
                />
              ) : null}
            </PageSection>
            </div>
          )}
        </div>
      ) : (
        <div
          id="galaxy-tabpanel-explore"
          role="tabpanel"
          aria-labelledby="galaxy-tab-explore"
          data-testid="galaxy-plaza-catalog"
          className="flex flex-col gap-[var(--density-section-gap)]"
        >
          {/*
            「我的星系」条撤销（2026-12-08，用户："星系的排版……感觉有些很多余"）：
            它和页签里的「我的星系」是同一个东西说两遍——快捷 chips 归页签管，
            探索页不再复述。随之删掉的还有只在条上出现的三行加载/错误/空态文案。
          */}

          {items.length === 0 ? (
            <p
              role="status"
              className="rounded-xl border border-dashed border-border bg-card/60 px-4 py-8 text-center text-meta text-muted-foreground"
            >
              还没有星系，星系创建后会显示在这里。
            </p>
          ) : null}

          {officialGalaxies.length > 0 ? (
            <PageSection id="official-galaxies" title="官方星系">
              {/*
                官方星系不再独占一整宽（featured 卡右侧 2/3 是空的，2026-12-08
                用户："有些很多余"）：与社区星系同一网格，官方身份由卡面上的
                官方徽章表达。
              */}
              <GalaxyGrid
                items={officialGalaxies}
                variant="official"
                featured
                className="grid-cols-1 lg:grid-cols-2"
                animate
              />
            </PageSection>
          ) : null}

          {items.length > 0 ? (
            <PageSection
              id="explore-galaxies"
              title="探索星系"
              count={communityGalaxies.length > 0 ? communityGalaxies.length : undefined}
            >
              {communityGalaxies.length > 0 ? (
                <GalaxyGrid
                  items={communityGalaxies}
                  variant="community"
                  className="sm:grid-cols-2 lg:grid-cols-3"
                  animate
                />
              ) : (
                <p
                  role="status"
                  className="rounded-xl border border-dashed border-border bg-card/60 px-4 py-8 text-center text-meta text-muted-foreground"
                >
                  还没有社区星系。官方星系可直接进入，社区星系开放后会出现在这里。
                </p>
              )}
            </PageSection>
          ) : null}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>申请创建星系</DialogTitle>
            <DialogDescription>
              满足创作条件后可申请创建社区星系，平台审核通过后你将成为星主。
            </DialogDescription>
          </DialogHeader>

          {eligibility && !eligibility.eligible ? (
            <p role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              {eligibility.reason ?? "暂不满足创建条件。"}（当前已公开发布 {eligibility.publishedArticleCount} / {eligibility.requiredPublishedArticles} 篇）
            </p>
          ) : (
            <form onSubmit={(event) => void handleSubmitApplication(event)} className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="galaxy-app-name" className="block text-meta font-semibold">
                  星系名称
                </label>
                <Input
                  id="galaxy-app-name"
                  value={appName}
                  onChange={(event) => setAppName(event.target.value)}
                  placeholder="例如：独立开发者"
                  maxLength={64}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="galaxy-app-slug" className="block text-meta font-semibold">
                  星系别名（URL slug）
                </label>
                <Input
                  id="galaxy-app-slug"
                  value={appSlug}
                  onChange={(event) => setAppSlug(event.target.value)}
                  placeholder="例如：indie-dev"
                  maxLength={64}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="galaxy-app-desc" className="block text-meta font-semibold">
                  星系简介（可选）
                </label>
                <Textarea
                  id="galaxy-app-desc"
                  value={appDescription}
                  onChange={(event) => setAppDescription(event.target.value)}
                  rows={2}
                  maxLength={512}
                />
              </div>
              <div className="space-y-1.5">
                <span className="block text-meta font-semibold">入群方式</span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={appJoinMode === "OPEN" ? "default" : "outline"}
                    className="rounded-full"
                    onClick={() => setAppJoinMode("OPEN")}
                  >
                    直接加入
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={appJoinMode === "APPROVAL" ? "default" : "outline"}
                    className="rounded-full"
                    onClick={() => setAppJoinMode("APPROVAL")}
                  >
                    需审核加入
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="galaxy-app-reason" className="block text-meta font-semibold">
                  申请理由
                </label>
                <Textarea
                  id="galaxy-app-reason"
                  value={appReason}
                  onChange={(event) => setAppReason(event.target.value)}
                  placeholder="说明星系的定位与后续运营计划"
                  rows={2}
                  maxLength={500}
                  required
                />
              </div>
              {appFeedback ? (
                <p
                  role={appFeedback.kind === "error" ? "alert" : "status"}
                  className={
                    appFeedback.kind === "error"
                      ? "text-sm text-destructive"
                      : "text-sm text-emerald-700"
                  }
                >
                  {appFeedback.text}
                </p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                  disabled={appSubmitting}
                >
                  关闭
                </Button>
                <Button type="submit" disabled={appSubmitting}>
                  {appSubmitting ? "提交中…" : "提交申请"}
                </Button>
              </DialogFooter>
            </form>
          )}

          {myApplications.length > 0 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-meta font-semibold text-primary">我的建系申请</p>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {myApplications.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{item.name}</span>
                    <span>
                      {item.status === "APPROVED"
                        ? "已通过"
                        : item.status === "REJECTED"
                          ? `未通过${item.rejectReason ? `：${item.rejectReason}` : ""}`
                          : "待审核"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </ArchetypeFrame>
  );
}
