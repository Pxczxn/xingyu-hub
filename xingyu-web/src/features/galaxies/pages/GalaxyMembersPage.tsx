import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/client";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxyMember } from "@/api/galaxies/galaxies.types";
import { ArchetypeFrame, FeedRow } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReauthenticateDialog } from "@/features/settings/ReauthenticateDialog";
import { getStoredRecentAuth } from "@/features/settings/recent-auth";
import { formatJoinedAt, galaxyMemberRoleLabel } from "../galaxy-labels";
import { GalaxyShell } from "../GalaxyShell";

type LoadState =
  { kind: "loading" } | { kind: "error" } | { kind: "ready"; members: GalaxyMember[] };

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

/**
 * Galaxy member roster (Phase 2H).
 *
 * Backend: `GET /api/v1/galaxies/{slug}/members?limit=N`, default 50. There is
 * no pagination cursor, so the list is capped rather than paged — a galaxy with
 * more members than the cap simply shows the first N.
 */
export function GalaxyMembersPage() {
  return (
    <GalaxyShell activeTab="members">
      {(galaxy, { refresh }) => (
        <GalaxyMembers slug={galaxy.slug} myRole={galaxy.myRole} onGalaxyChanged={refresh} />
      )}
    </GalaxyShell>
  );
}

const MEMBER_LIMIT = 50;

/** 管理身份计数：OWNER 与 ADMIN 同属「管理者」，未知角色不计入任何一侧。 */
function managerCount(members: GalaxyMember[]): number {
  return members.filter((member) => {
    const role = (member.role ?? "").trim().toUpperCase();
    return role === "OWNER" || role === "ADMIN";
  }).length;
}

/** 最近一次加入的时间戳；缺失或不可解析一律当 0，让它们排到最后。 */
function joinedAtMs(value: string | null | undefined): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function GalaxyMembers({
  slug,
  myRole,
  onGalaxyChanged,
}: {
  slug: string;
  myRole?: string | null;
  onGalaxyChanged: () => void;
}) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [roleFilter, setRoleFilter] = useState<"ALL" | "MANAGER" | "MEMBER">("ALL");
  const [keyword, setKeyword] = useState("");
  const [actionPendingId, setActionPendingId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<GalaxyMember | null>(null);
  const [confirmTransfer, setConfirmTransfer] = useState<GalaxyMember | null>(null);
  const [transferReauthOpen, setTransferReauthOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run `active` guard. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    galaxiesApi
      .listMembers(slug, MEMBER_LIMIT)
      .then((members) => {
        if (active) setState({ kind: "ready", members });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({ kind: isNotFound(err) ? "ready" : "error", members: [] } as LoadState);
      });
    return () => {
      active = false;
    };
  }, [slug, reloadKey]);

  const members = state.kind === "ready" ? state.members : [];
  const managers = managerCount(members);
  const latest = [...members].sort((a, b) => joinedAtMs(b.joinedAt) - joinedAtMs(a.joinedAt))[0];

  const visibleMembers = useMemo(() => {
    const trimmed = keyword.trim().toLowerCase();
    return members.filter((member) => {
      const role = (member.role ?? "").trim().toUpperCase();
      const isManager = role === "OWNER" || role === "ADMIN";
      if (roleFilter === "MANAGER" && !isManager) return false;
      if (roleFilter === "MEMBER" && isManager) return false;
      if (!trimmed) return true;
      const name = (member.displayName ?? "").toLowerCase();
      const username = (member.username ?? "").toLowerCase();
      return name.includes(trimmed) || username.includes(trimmed);
    });
  }, [members, roleFilter, keyword]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" title="成员加载失败" description="请稍后重试。" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }

  /*
   * SK3 控制台 · H 壳 / D 紧 / R 齐（A §3 的 GalaxyMembers 行）。
   *
   *   skeleton="SK3"    → 控制台栅格。**不传 `rail`**，于是 `SOLO.SK3` 生效：
   *                       只有一列，所有区块与内容列同宽同边 —— 这就是 R=齐。
   *   header="shell"    → H=壳：标题由 `GalaxyShell` 出（`GalaxyShell.tsx:363`）。
   *                       A 类壳（A §7.2）→ 页内**不得再出 h1**，本文件没有 h1，
   *                       标题层级从 h2（`.section-heading`）起。
   *   density="compact" → D=紧：成员是**发丝线行**，没有逐项卡面（`FeedRow` 自带
   *                       `border-b` 分隔）。A §1 的 SK3 解剖是从「量化带」开始，
   *                       所以行流之前先给一条由 `members` 派生的计数带。
   *
   * 与同域 GalaxyDetailPage（SK3·壳/松/错）的一眼之别：本页**无轨 + 发丝线行**，
   * 详情页**有右轨 + 独立卡面**。
   *
   * 量化带的三个数字全部可由本页已取回的 `members` 复核（总数 / 管理者数 /
   * 最近加入），不新增请求，也不编造后端没有的「活跃度」类指标。
   */
  const actorRole = (myRole ?? "").trim().toUpperCase();
  const isOwner = actorRole === "OWNER";
  const isAdmin = actorRole === "ADMIN";

  async function handleRoleChange(member: GalaxyMember, nextRole: "ADMIN" | "MEMBER") {
    setActionPendingId(member.userId);
    setActionError(null);
    try {
      await galaxiesApi.updateMemberRole(slug, member.userId, nextRole);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.problem.detail : "操作失败，请稍后重试。");
    } finally {
      setActionPendingId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!confirmRemove) return;
    setActionPendingId(confirmRemove.userId);
    setActionError(null);
    try {
      await galaxiesApi.removeMember(slug, confirmRemove.userId);
      setConfirmRemove(null);
      setReloadKey((k) => k + 1);
      onGalaxyChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.problem.detail : "移出失败，请稍后重试。");
    } finally {
      setActionPendingId(null);
    }
  }

  async function executeTransfer(target: GalaxyMember, recentAuthId: string) {
    setActionPendingId(target.userId);
    setActionError(null);
    try {
      await galaxiesApi.transferOwner(slug, target.userId, recentAuthId);
      setConfirmTransfer(null);
      setReloadKey((k) => k + 1);
      onGalaxyChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.problem.detail : "转让失败，请稍后重试。");
    } finally {
      setActionPendingId(null);
    }
  }

  function handleConfirmTransfer() {
    if (!confirmTransfer) return;
    const recentAuthId = getStoredRecentAuth()?.id;
    if (!recentAuthId) {
      setTransferReauthOpen(true);
      return;
    }
    void executeTransfer(confirmTransfer, recentAuthId);
  }

  function handleTransferReauthVerified() {
    if (!confirmTransfer) return;
    const recentAuthId = getStoredRecentAuth()?.id;
    if (!recentAuthId) {
      setActionError("二次验证已过期，请重新点击「确认转让」并再次验证。");
      return;
    }
    void executeTransfer(confirmTransfer, recentAuthId);
  }

  return (
    <ArchetypeFrame skeleton="SK3" header="shell" density="compact">
      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}
      <section aria-labelledby="galaxy-members-roster">
        <div className="mb-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="galaxy-members-roster" className="section-heading">
              名册
            </h2>
            <p className="text-meta tabular-nums text-muted-foreground">
              共 {members.length} 位成员 · {managers} 位管理者
              {latest ? ` · 最近加入 ${formatJoinedAt(latest.joinedAt)}` : ""}
            </p>
          </div>
          {members.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "ALL", label: "全部" },
                    { key: "MANAGER", label: "管理者" },
                    { key: "MEMBER", label: "成员" },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.key}
                    type="button"
                    size="sm"
                    variant={roleFilter === item.key ? "default" : "outline"}
                    className="rounded-full"
                    onClick={() => setRoleFilter(item.key)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
              <label className="relative block w-full sm:w-56">
                <span className="sr-only">搜索成员</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70"
                  aria-hidden
                />
                <input
                  type="search"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="搜索成员"
                  aria-label="搜索成员"
                  className="focus-ring h-8 w-full rounded-lg border border-input bg-card pl-8 pr-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 focus-visible:border-accent-line"
                />
              </label>
            </div>
          ) : null}
        </div>
        {members.length === 0 ? (
          <PageState kind="empty" title="暂无公开成员" description="成员加入后会显示在这里。" />
        ) : visibleMembers.length === 0 ? (
          <PageState kind="empty" title="没有匹配的成员" description="换个关键词或筛选条件试试。" />
        ) : (
          <ul className="flex flex-col rounded-card border border-border/70 bg-card px-4 sm:px-5">
            {visibleMembers.map((member) => {
              const name = member.displayName || member.username;
              return (
                <FeedRow
                  key={member.userId}
                  lead={
                    <Avatar className="h-10 w-10">
                      {member.avatar ? <AvatarImage src={member.avatar} alt={name} /> : null}
                      <AvatarFallback className="bg-surface-sunken text-sm font-semibold text-foreground">
                        {name.trim().charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  }
                  meta={
                    <time dateTime={member.joinedAt ?? undefined} className="tabular-nums">
                      {formatJoinedAt(member.joinedAt)}
                    </time>
                  }
                >
                  <Link
                    to={`/u/${encodeURIComponent(member.username)}`}
                    className="focus-ring group inline-flex max-w-full flex-wrap items-baseline gap-x-2 rounded-sm"
                  >
                    <span className="truncate text-card font-semibold text-primary transition-colors group-hover:text-accent-strong">
                      {name}
                    </span>
                    <span className="truncate text-meta text-muted-foreground">
                      @{member.username}
                    </span>
                  </Link>
                  <span className="mt-1 inline-flex rounded-full bg-surface-sunken px-2 py-0.5 text-caption text-muted-foreground">
                    {galaxyMemberRoleLabel(member.role)}
                  </span>
                  {(() => {
                    const targetRole = (member.role ?? "").trim().toUpperCase();
                    const canToggleAdmin = isOwner && targetRole !== "OWNER";
                    const canTransfer = isOwner && targetRole !== "OWNER";
                    const canRemove =
                      (isOwner && targetRole !== "OWNER") || (isAdmin && targetRole === "MEMBER");
                    if (!canToggleAdmin && !canTransfer && !canRemove) return null;
                    return (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {canToggleAdmin ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={actionPendingId === member.userId}
                            onClick={() =>
                              void handleRoleChange(
                                member,
                                targetRole === "ADMIN" ? "MEMBER" : "ADMIN",
                              )
                            }
                          >
                            {targetRole === "ADMIN" ? "取消管理员" : "设为管理员"}
                          </Button>
                        ) : null}
                        {canTransfer ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={actionPendingId === member.userId}
                            onClick={() => setConfirmTransfer(member)}
                          >
                            转让星主
                          </Button>
                        ) : null}
                        {canRemove ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={actionPendingId === member.userId}
                            onClick={() => setConfirmRemove(member)}
                          >
                            移出
                          </Button>
                        ) : null}
                      </div>
                    );
                  })()}
                </FeedRow>
              );
            })}
          </ul>
        )}
      </section>

      <Dialog open={confirmRemove !== null} onOpenChange={(open) => !open && setConfirmRemove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>移出成员</DialogTitle>
            <DialogDescription>
              确定要将 {confirmRemove?.displayName || confirmRemove?.username} 移出该星系吗？
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmRemove(null)}
              disabled={actionPendingId !== null}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmRemove()}
              disabled={actionPendingId !== null}
            >
              确认移出
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmTransfer !== null}
        onOpenChange={(open) => !open && setConfirmTransfer(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>转让星主</DialogTitle>
            <DialogDescription>
              确定要将星主身份转让给 {confirmTransfer?.displayName || confirmTransfer?.username} 吗？转让后你将变为管理员。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmTransfer(null)}
              disabled={actionPendingId !== null}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmTransfer()}
              disabled={actionPendingId !== null}
            >
              确认转让
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ReauthenticateDialog
        open={transferReauthOpen}
        onOpenChange={setTransferReauthOpen}
        onVerified={handleTransferReauthVerified}
      />
    </ArchetypeFrame>
  );
}
