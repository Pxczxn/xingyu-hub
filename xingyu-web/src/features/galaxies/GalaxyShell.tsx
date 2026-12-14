import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "@/api/client";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxySummary } from "@/api/galaxies/galaxies.types";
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
import { Textarea } from "@/components/ui/textarea";
import { GalaxyVisual } from "@/components/visual/GalaxyVisual";
import { useAuth } from "@/features/auth/auth.store";
import { cn } from "@/lib/cn";
import { galaxyKindLabel, galaxyMemberRoleLabel } from "./galaxy-labels";

/*
 * Shared shell for the three galaxy sub-pages (Phase 2H → Phase 4.3).
 *
 * The galaxy is keyed by `slug` in the URL — the backend has no /galaxies/{id}
 * route, so the slug IS the identifier here. The shell owns the single galaxy
 * fetch so 详情 / 成员 / 内容 all render the same header and load/404 states
 * instead of three drifting copies.
 *
 * Phase 4.3 (Galaxy Identity Contract): the header is the Hero — cover
 * (designed fallback to the deterministic visual), official badge, joinMode
 * hint, description (rendered ONLY when admin wrote one — faking copy would
 * be lying for operations), member count and the viewer-scoped content count.
 * The membership control reads `joined`/`joinMode` straight from the payload;
 * the old listMine full-scan and the join→409→apply probe are gone.
 */

export type GalaxyLoadState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error" }
  | { kind: "ready"; galaxy: GalaxySummary };

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

export function isGalaxyManager(role: string | null | undefined): boolean {
  const normalized = (role ?? "").trim().toUpperCase();
  return normalized === "OWNER" || normalized === "ADMIN";
}

const TABS = [
  { key: "overview", label: "星系概览", to: "" },
  { key: "members", label: "成员", to: "/members" },
  { key: "content", label: "内容", to: "/content" },
  { key: "manage", label: "管理", to: "/manage" },
] as const;

export function useGalaxy(slug: string) {
  const [state, setState] = useState<GalaxyLoadState>({ kind: "loading" });
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    if (!slug) {
      setState({ kind: "unavailable" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    galaxiesApi
      .getBySlug(slug)
      .then((galaxy) => {
        if (active) setState({ kind: "ready", galaxy });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({ kind: isNotFound(err) ? "unavailable" : "error" });
      });
    return () => {
      active = false;
    };
  }, [slug, retryToken]);

  const retry = useCallback(() => setRetryToken((token) => token + 1), []);
  return { state, retry };
}

/** Decodes the URL segment; a raw `%` would otherwise throw inside decodeURIComponent. */
export function useGalaxySlug(): string {
  const { slug: raw = "" } = useParams<{ slug: string }>();
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function galaxyMemberLabel(memberCount: number): string {
  return memberCount > 0 ? `${memberCount} 位成员` : "暂无成员";
}

type JoinStatus = "idle" | "joining" | "applying" | "joined" | "pending" | "error";

/**
 * Membership state + the join/leave/apply action（Galaxy Identity Contract，
 * 2026-10-10 Phase 4.3）。
 *
 * `joined` 与 `joinMode` 来自详情 payload（GET /galaxies/{slug}），不再做
 * listMine 全量探测与 join→409→apply 猜测：OPEN 一键加入；APPROVAL 直接展示
 * 申请流（附留言输入）。退出沿用 Phase 3 的 DELETE 语义；加入/退出成功后通过
 * `onMembershipChanged`（→ useGalaxy.retry）刷新成员与内容计数。
 */
export function useGalaxyMembership(
  slug: string,
  initialJoined: boolean,
  joinMode: string,
  onMembershipChanged?: () => void,
  initialPending = false,
) {
  const { isAuthenticated } = useAuth();
  const [joined, setJoined] = useState(initialJoined);
  const [status, setStatus] = useState<JoinStatus>(initialPending ? "pending" : "idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setJoined(initialJoined);
  }, [initialJoined]);

  useEffect(() => {
    if (initialPending && !initialJoined) {
      setStatus("pending");
    }
  }, [initialPending, initialJoined]);

  const act = useCallback(async () => {
    setErrorMessage(null);
    if (joinMode === "APPROVAL") {
      setStatus("applying");
      try {
        const request = await galaxiesApi.apply(slug, message.trim() || undefined);
        if (request.status === "APPROVED") {
          setJoined(true);
          setStatus("joined");
          onMembershipChanged?.();
        } else {
          setStatus("pending");
        }
      } catch (err: unknown) {
        setStatus("error");
        setErrorMessage(err instanceof ApiError ? err.problem.detail : "申请失败，请稍后重试。");
      }
      return;
    }
    setStatus("joining");
    try {
      await galaxiesApi.join(slug);
      setJoined(true);
      setStatus("joined");
      onMembershipChanged?.();
    } catch (err: unknown) {
      setStatus("error");
      setErrorMessage(err instanceof ApiError ? err.problem.detail : "加入失败，请稍后重试。");
    }
  }, [slug, joinMode, message, onMembershipChanged]);

  const onLeave = useCallback(async () => {
    setErrorMessage(null);
    setStatus("joining");
    try {
      await galaxiesApi.leave(slug);
      setJoined(false);
      setStatus("idle");
      onMembershipChanged?.();
    } catch (err: unknown) {
      setStatus("error");
      setErrorMessage(err instanceof ApiError ? err.problem.detail : "退出失败，请稍后重试。");
    }
  }, [slug, onMembershipChanged]);

  return {
    isAuthenticated,
    joined,
    status,
    errorMessage,
    message,
    setMessage,
    act,
    onLeave,
  };
}

function GalaxyJoinControl({
  galaxy,
  onMembershipChanged,
}: {
  galaxy: GalaxySummary;
  onMembershipChanged?: () => void;
}) {
  const { isAuthenticated, joined, status, errorMessage, message, setMessage, act, onLeave } =
    useGalaxyMembership(
      galaxy.slug,
      galaxy.joined === true,
      galaxy.joinMode,
      onMembershipChanged,
      galaxy.pendingJoinRequest === true,
    );
  const [applyOpen, setApplyOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);

  if (!isAuthenticated) {
    return (
      <Link
        to={`/login?returnTo=${encodeURIComponent(`/galaxies/${galaxy.slug}`)}`}
        className="text-sm text-accent-strong hover:underline"
      >
        登录后加入星系
      </Link>
    );
  }

  const normalizedRole = (galaxy.myRole ?? "").trim().toUpperCase();
  const isManager = normalizedRole === "OWNER" || normalizedRole === "ADMIN";

  if (joined || status === "joined") {
    return (
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-sm text-muted-foreground">
          {isManager ? galaxyMemberRoleLabel(galaxy.myRole) : "已加入星系"}
        </span>
        {!isManager ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={status === "joining"}
              onClick={() => setLeaveOpen(true)}
            >
              {status === "joining" ? "正在退出…" : "退出星系"}
            </Button>
            <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>退出星系</DialogTitle>
                  <DialogDescription>
                    确定要退出《{galaxy.name}》吗？
                    {galaxy.joinMode === "APPROVAL" ? "退出后再次加入需要重新提交申请。" : ""}
                  </DialogDescription>
                </DialogHeader>
                {status === "error" && errorMessage ? (
                  <p role="alert" className="text-sm text-destructive">
                    {errorMessage}
                  </p>
                ) : null}
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLeaveOpen(false)}
                    disabled={status === "joining"}
                  >
                    取消
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={status === "joining"}
                    onClick={() => {
                      void onLeave().then(() => setLeaveOpen(false));
                    }}
                  >
                    {status === "joining" ? "正在退出…" : "确认退出"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        ) : null}
      </div>
    );
  }

  if (status === "pending") {
    return <span className="text-sm text-muted-foreground">申请已提交，等待审核</span>;
  }

  const isApproval = galaxy.joinMode === "APPROVAL";

  if (isApproval) {
    return (
      <div className="flex flex-col items-start gap-1.5 sm:items-end">
        <Button
          type="button"
          variant="default"
          size="sm"
          disabled={status === "applying"}
          onClick={() => setApplyOpen(true)}
        >
          申请加入
        </Button>
        <span className="text-xs text-muted-foreground">需审核</span>
        <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>申请加入《{galaxy.name}》</DialogTitle>
              <DialogDescription>该星系需管理员审核，可附一段简短说明。</DialogDescription>
            </DialogHeader>
            <Textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="申请说明（可选）"
              aria-label="申请说明"
              rows={3}
              maxLength={200}
            />
            {status === "error" && errorMessage ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setApplyOpen(false)}
                disabled={status === "applying"}
              >
                取消
              </Button>
              <Button
                type="button"
                disabled={status === "applying"}
                onClick={() => {
                  void act().then(() => setApplyOpen(false));
                }}
              >
                {status === "applying" ? "正在提交申请…" : "提交申请"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <Button
        variant="default"
        size="sm"
        disabled={status === "joining"}
        onClick={() => void act()}
      >
        {status === "joining" ? "正在加入…" : "加入星系"}
      </Button>
      {status === "error" && errorMessage ? (
        <span role="alert" className="text-sm text-destructive">
          {errorMessage}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Renders the loading / 404 / error states and the shared galaxy header.
 * Pages pass their body as `children`, which only mounts once the galaxy
 * resolves — so children may assume a non-null galaxy.
 */
export function GalaxyShell({
  activeTab,
  children,
}: {
  activeTab: (typeof TABS)[number]["key"];
  children: (galaxy: GalaxySummary, helpers: { refresh: () => void }) => React.ReactNode;
}) {
  const slug = useGalaxySlug();
  const { state, retry } = useGalaxy(slug);
  // coverUrl 资源加载失败时回退装饰图；换星系时重置
  const [coverBroken, setCoverBroken] = useState(false);
  useEffect(() => setCoverBroken(false), [state.kind === "ready" ? state.galaxy.slug : ""]);

  if (!slug) return <PageState kind="empty" title="星系不存在或尚未公开" />;
  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" />
        <div className="text-center">
          <Button variant="outline" onClick={retry}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }
  if (state.kind === "unavailable") {
    return (
      <div className="section-gap">
        <PageState
          kind="empty"
          title="星系不存在或尚未公开"
          description="它可能已被移除，或链接有误。"
        />
        <p className="text-center">
          <Link to="/galaxies" className="text-sm text-accent-strong hover:underline">
            返回星系广场
          </Link>
        </p>
      </div>
    );
  }

  const { galaxy } = state;
  const approval = galaxy.joinMode === "APPROVAL";
  const canManage = isGalaxyManager(galaxy.myRole);
  const visibleTabs = canManage ? TABS : TABS.filter((tab) => tab.key !== "manage");

  return (
    <article className="section-gap">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/galaxies"
          className="focus-ring inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          返回星系
        </Link>
        {galaxy.joined ? (
          <Link
            to={`/galaxies/${encodeURIComponent(galaxy.slug)}/workbench`}
            className="focus-ring rounded-pill border border-border/70 bg-card px-3 py-1 text-caption font-medium text-primary transition-colors hover:border-border-strong hover:text-accent-strong"
          >
            进入工作台
          </Link>
        ) : null}
      </div>

      <header className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-5 sm:gap-6">
            {galaxy.coverUrl && !coverBroken ? (
              <img
                src={galaxy.coverUrl}
                alt={`${galaxy.name} 封面`}
                onError={() => setCoverBroken(true)}
                className="h-24 w-36 shrink-0 rounded-lg border border-border/60 object-cover sm:h-32 sm:w-52"
              />
            ) : (
              <GalaxyVisual
                stableKey={galaxy.slug}
                official={galaxy.official}
                variant="masthead"
                className="h-24 w-36 sm:h-32 sm:w-52"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="eyebrow">
                <span>{galaxyKindLabel(galaxy.official)}</span>
                {approval ? (
                  <span className="font-medium tracking-[0.16em] text-muted-foreground">
                    · 需申请加入
                  </span>
                ) : null}
              </p>
              <h1 className="mt-1.5 truncate text-h1 text-primary">
                {galaxy.name}
              </h1>
              {galaxy.description ? (
                <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                  {galaxy.description}
                </p>
              ) : null}
              <p className="mt-2 text-sm text-foreground-soft">
                <span>{galaxyMemberLabel(galaxy.memberCount)}</span>
                {typeof galaxy.contentCount === "number" ? (
                  <span className="text-muted-foreground"> · {galaxy.contentCount} 篇内容</span>
                ) : null}
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <GalaxyJoinControl galaxy={galaxy} onMembershipChanged={retry} />
          </div>
        </div>
      </header>

      {/*
        sticky（设计方案 §3.4 第 2 行）。身份头滚走后，这三个 tab 是「我在看哪个
        星系的哪一页」的唯一剩余线索，而概览页下面还有一屏内容。

        `top-24` 而非 `top-0`：shell header 自己就是 `sticky top-0 z-header`(30)，钉在
        `top-0` 的导航会滑到它下面去。96px（6rem）是内容级 sticky 的既有取值，
        现在仍在用同一档的是 `RulesPage.tsx:116`（`lg:sticky lg:top-24`）。
        `TopicHeader` **不再参与**这个对齐：阶段三 · 批次 A 已把它改成无面
        masthead 并去掉 `lg:sticky lg:top-24 lg:z-20`（`TopicHeader.tsx:10-20`）。

        背景必须不透明（`bg-background`，不是 `/95`）：半透明的 sticky 条会让
        正文从底下透出来。层级用 `--z-rail`(20)：低于 shell header 的
        `--z-header`(30)，也低于 menu/popover/modal/drawer/toast。
      */}
      <nav
        aria-label="星系导航"
        className="flex flex-wrap gap-6 border-b border-border/70 bg-background pb-2 pt-2 lg:sticky lg:top-[var(--shell-header-height)] lg:z-rail"
      >
        {visibleTabs.map((tab) => (
          <Link
            key={tab.key}
            to={`/galaxies/${encodeURIComponent(galaxy.slug)}${tab.to}`}
            aria-current={activeTab === tab.key ? "page" : undefined}
            className={cn(
              "focus-ring relative rounded-none px-1 pb-2 text-sm transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-center after:scale-x-0 after:bg-accent after:transition-transform",
              activeTab === tab.key
                ? "font-medium text-primary after:scale-x-100"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {children(galaxy, { refresh: retry })}
    </article>
  );
}
