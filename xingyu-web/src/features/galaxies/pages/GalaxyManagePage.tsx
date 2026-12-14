import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/client";
import { filesApi } from "@/api/files/files.api";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type {
  GalaxyContentSubmission,
  GalaxyInvite,
  GalaxyInviteCandidate,
  GalaxyJoinRequest,
  GalaxySummary,
} from "@/api/galaxies/galaxies.types";
import { ArchetypeFrame } from "@/components/layout";
import { contentHref } from "@/components/shared/ContentCard";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GalaxyVisual } from "@/components/visual/GalaxyVisual";
import { formatRelativeTime } from "@/lib/relative-time";
import { galaxyContentTypeLabel } from "../galaxy-labels";
import { GalaxyShell, isGalaxyManager } from "../GalaxyShell";

type ManageSubTab = "join-requests" | "content-submissions" | "invites" | "settings";

export function GalaxyManagePage() {
  return (
    <GalaxyShell activeTab="manage">
      {(galaxy, { refresh }) => {
        if (!isGalaxyManager(galaxy.myRole)) {
          return (
            <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
              <div className="section-gap">
                <PageState
                  kind="empty"
                  title="仅星系管理者可访问"
                  description="需要星系创建者或管理员身份才能管理该星系。"
                />
                <p className="text-center">
                  <Link
                    to={`/galaxies/${encodeURIComponent(galaxy.slug)}`}
                    className="text-sm text-accent-strong hover:underline"
                  >
                    返回星系概览
                  </Link>
                </p>
              </div>
            </ArchetypeFrame>
          );
        }

        return (
          <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
            <GalaxyManageWorkspace galaxy={galaxy} onGalaxyChanged={refresh} />
          </ArchetypeFrame>
        );
      }}
    </GalaxyShell>
  );
}

function GalaxyManageWorkspace({
  galaxy,
  onGalaxyChanged,
}: {
  galaxy: GalaxySummary;
  onGalaxyChanged: () => void;
}) {
  const [subTab, setSubTab] = useState<ManageSubTab>("join-requests");
  const [joinRequests, setJoinRequests] = useState<GalaxyJoinRequest[]>([]);
  const [submissions, setSubmissions] = useState<GalaxyContentSubmission[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingLists(true);
    setListError(null);
    Promise.all([
      galaxiesApi.listJoinRequests(galaxy.slug),
      galaxiesApi.listContentSubmissions(galaxy.slug),
    ])
      .then(([requests, subs]) => {
        if (!active) return;
        setJoinRequests(requests);
        setSubmissions(subs);
      })
      .catch(() => {
        if (active) setListError("待审列表加载失败，请稍后重试。");
      })
      .finally(() => {
        if (active) setLoadingLists(false);
      });
    return () => {
      active = false;
    };
  }, [galaxy.slug]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={subTab === "join-requests" ? "default" : "outline"}
          className="rounded-full"
          onClick={() => setSubTab("join-requests")}
        >
          入群审批{joinRequests.length > 0 ? ` (${joinRequests.length})` : ""}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={subTab === "content-submissions" ? "default" : "outline"}
          className="rounded-full"
          onClick={() => setSubTab("content-submissions")}
        >
          内容审核{submissions.length > 0 ? ` (${submissions.length})` : ""}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={subTab === "invites" ? "default" : "outline"}
          className="rounded-full"
          onClick={() => setSubTab("invites")}
        >
          邀请成员
        </Button>
        <Button
          type="button"
          size="sm"
          variant={subTab === "settings" ? "default" : "outline"}
          className="rounded-full"
          onClick={() => setSubTab("settings")}
        >
          星系设置
        </Button>
      </div>

      {listError && subTab !== "settings" ? (
        <p role="alert" className="text-sm text-destructive">
          {listError}
        </p>
      ) : null}

      {subTab === "join-requests" ? (
        <JoinRequestsPanel
          slug={galaxy.slug}
          loading={loadingLists}
          items={joinRequests}
          onResolved={(id, approved) => {
            setJoinRequests((prev) => prev.filter((item) => item.id !== id));
            if (approved) onGalaxyChanged();
          }}
        />
      ) : subTab === "content-submissions" ? (
        <ContentSubmissionsPanel
          slug={galaxy.slug}
          loading={loadingLists}
          items={submissions}
          onResolved={(id, approved) => {
            setSubmissions((prev) => prev.filter((item) => item.id !== id));
            if (approved) onGalaxyChanged();
          }}
        />
      ) : subTab === "invites" ? (
        <InvitesPanel slug={galaxy.slug} />
      ) : (
        <GalaxySettingsPanel galaxy={galaxy} onSaved={onGalaxyChanged} />
      )}
    </div>
  );
}

function JoinRequestsPanel({
  slug,
  loading,
  items,
  onResolved,
}: {
  slug: string;
  loading: boolean;
  items: GalaxyJoinRequest[];
  onResolved: (id: string, approved: boolean) => void;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<GalaxyJoinRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  if (loading) return <PageState kind="loading" />;
  if (items.length === 0) {
    return <PageState kind="empty" title="暂无待审入群申请" description="新的入群申请会显示在这里。" />;
  }

  async function handleApprove(item: GalaxyJoinRequest) {
    setPendingId(item.id);
    setErrorText(null);
    try {
      await galaxiesApi.approveJoinRequest(slug, item.id);
      onResolved(item.id, true);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.problem.detail : "操作失败，请稍后重试。");
    } finally {
      setPendingId(null);
    }
  }

  async function handleConfirmReject() {
    if (!rejectTarget) return;
    setPendingId(rejectTarget.id);
    setErrorText(null);
    try {
      await galaxiesApi.rejectJoinRequest(
        slug,
        rejectTarget.id,
        rejectReason.trim() || undefined,
      );
      onResolved(rejectTarget.id, false);
      setRejectTarget(null);
      setRejectReason("");
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.problem.detail : "操作失败，请稍后重试。");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-3">
      {errorText ? (
        <p role="alert" className="text-sm text-destructive">
          {errorText}
        </p>
      ) : null}
      <ul className="divide-y divide-border rounded-card border border-border/70 bg-card">
        {items.map((item) => {
          const name = item.applicantDisplayName || item.applicantUsername || "星友";
          const timeLabel = formatRelativeTime(item.createdAt);
          return (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Avatar className="h-9 w-9 shrink-0">
                  {item.applicantAvatar ? (
                    <AvatarImage src={item.applicantAvatar} alt={name} />
                  ) : null}
                  <AvatarFallback className="bg-surface-sunken text-xs font-medium text-foreground">
                    {name.trim().charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    {item.applicantUsername ? (
                      <Link
                        to={`/u/${encodeURIComponent(item.applicantUsername)}`}
                        className="focus-ring rounded-sm text-sm font-semibold text-primary hover:text-accent-strong"
                      >
                        {name}
                      </Link>
                    ) : (
                      <span className="text-sm font-semibold text-primary">{name}</span>
                    )}
                    {item.applicantUsername ? (
                      <span className="text-meta text-muted-foreground">
                        @{item.applicantUsername}
                      </span>
                    ) : null}
                    {timeLabel ? (
                      <span className="text-caption tabular-nums text-muted-foreground">
                        {timeLabel}
                      </span>
                    ) : null}
                  </div>
                  {item.message ? (
                    <p className="mt-1 text-sm text-muted-foreground">{item.message}</p>
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={pendingId === item.id}
                  onClick={() => void handleApprove(item)}
                >
                  通过
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pendingId === item.id}
                  onClick={() => {
                    setRejectTarget(item);
                    setRejectReason("");
                  }}
                >
                  拒绝
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={rejectTarget !== null} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>拒绝入群申请</DialogTitle>
            <DialogDescription>可填写拒绝说明（可选），申请人将收到站内通知。</DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="拒绝说明（可选）"
            aria-label="拒绝说明"
            rows={2}
            maxLength={200}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectTarget(null)}
              disabled={pendingId !== null}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmReject()}
              disabled={pendingId !== null}
            >
              确认拒绝
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ContentSubmissionsPanel({
  slug,
  loading,
  items,
  onResolved,
}: {
  slug: string;
  loading: boolean;
  items: GalaxyContentSubmission[];
  onResolved: (id: string, approved: boolean) => void;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<GalaxyContentSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  if (loading) return <PageState kind="loading" />;
  if (items.length === 0) {
    return <PageState kind="empty" title="暂无待审内容推荐" description="成员推荐的作品会显示在这里。" />;
  }

  async function handleApprove(item: GalaxyContentSubmission) {
    setPendingId(item.id);
    setErrorText(null);
    try {
      await galaxiesApi.approveContentSubmission(slug, item.id);
      onResolved(item.id, true);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.problem.detail : "操作失败，请稍后重试。");
    } finally {
      setPendingId(null);
    }
  }

  async function handleConfirmReject() {
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setErrorText("请填写拒绝理由。");
      return;
    }
    setPendingId(rejectTarget.id);
    setErrorText(null);
    try {
      await galaxiesApi.rejectContentSubmission(slug, rejectTarget.id, reason);
      onResolved(rejectTarget.id, false);
      setRejectTarget(null);
      setRejectReason("");
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.problem.detail : "操作失败，请稍后重试。");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-3">
      {errorText ? (
        <p role="alert" className="text-sm text-destructive">
          {errorText}
        </p>
      ) : null}
      <ul className="divide-y divide-border rounded-card border border-border/70 bg-card">
        {items.map((item) => {
          const timeLabel = formatRelativeTime(item.createdAt);
          return (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
                  <span>{galaxyContentTypeLabel(item.objectType)}</span>
                  <span>推荐人 {item.submitterName}</span>
                  {timeLabel ? <span className="tabular-nums">{timeLabel}</span> : null}
                </div>
                {item.title ? (
                  <Link
                    to={contentHref({ id: item.objectId, objectType: item.objectType })}
                    className="focus-ring mt-0.5 block truncate rounded-sm text-sm font-semibold text-primary hover:text-accent-strong"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <p className="mt-0.5 text-sm text-muted-foreground">内容不可用</p>
                )}
                {item.note ? (
                  <p className="mt-1 text-sm text-muted-foreground">推荐语：{item.note}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={pendingId === item.id || !item.title}
                  onClick={() => void handleApprove(item)}
                >
                  通过上架
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pendingId === item.id}
                  onClick={() => {
                    setRejectTarget(item);
                    setRejectReason("");
                    setErrorText(null);
                  }}
                >
                  拒绝
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={rejectTarget !== null} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>拒绝内容推荐</DialogTitle>
            <DialogDescription>请填写拒绝理由，推荐人将收到站内通知。</DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="请填写拒绝理由"
            aria-label="拒绝理由"
            rows={2}
            maxLength={200}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectTarget(null)}
              disabled={pendingId !== null}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmReject()}
              disabled={pendingId !== null || !rejectReason.trim()}
            >
              确认拒绝
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InvitesPanel({ slug }: { slug: string }) {
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<GalaxyInviteCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<GalaxyInviteCandidate | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [invites, setInvites] = useState<GalaxyInvite[]>([]);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [loadingInvites, setLoadingInvites] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingInvites(true);
    galaxiesApi
      .listInvites(slug)
      .then((rows) => {
        if (active) setInvites(rows);
      })
      .catch(() => {
        /* ignore */
      })
      .finally(() => {
        if (active) setLoadingInvites(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  async function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setCandidates([]);
      return;
    }
    setSearching(true);
    setFeedback(null);
    try {
      const list = await galaxiesApi.searchInviteCandidates(slug, trimmed);
      setCandidates(list);
    } catch {
      setFeedback({ kind: "error", text: "搜索星友失败，请稍后重试。" });
    } finally {
      setSearching(false);
    }
  }

  async function handleSendInvite() {
    if (!selectedUser) return;
    setSending(true);
    setFeedback(null);
    try {
      const created = await galaxiesApi.createInvite(slug, {
        username: selectedUser.username,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setInvites((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setSelectedUser(null);
      setNote("");
      setCandidates([]);
      setQuery("");
      setFeedback({ kind: "ok", text: "邀请已发出，对方将收到站内通知。" });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.problem.detail : "发送邀请失败，请稍后重试。",
      });
    } finally {
      setSending(false);
    }
  }

  async function handleRevoke(inviteId: string) {
    setRevokingId(inviteId);
    setFeedback(null);
    try {
      await galaxiesApi.revokeInvite(slug, inviteId);
      setInvites((prev) =>
        prev.map((item) => (item.id === inviteId ? { ...item, status: "REVOKED" } : item)),
      );
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.problem.detail : "撤销失败，请稍后重试。",
      });
    } finally {
      setRevokingId(null);
    }
  }

  const statusLabel: Record<string, string> = {
    PENDING: "待处理",
    ACCEPTED: "已接受",
    DECLINED: "已拒绝",
    REVOKED: "已撤销",
    EXPIRED: "已过期",
  };

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-card border border-border/70 bg-card p-5">
        <div>
          <h3 className="text-h3 text-primary">站内定向邀请</h3>
          <p className="mt-1 text-meta text-muted-foreground">
            搜索星友并发送加入邀请，对方接受后可直接加入星系。
          </p>
        </div>

        <form onSubmit={(event) => void handleSearch(event)} className="flex flex-wrap gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="输入星友用户名或昵称"
            aria-label="搜索星友"
            className="max-w-xs"
          />
          <Button type="submit" variant="outline" size="sm" disabled={searching}>
            {searching ? "搜索中…" : "搜索"}
          </Button>
        </form>

        {candidates.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border/70">
            {candidates.map((candidate) => {
              const name = candidate.displayName || candidate.username;
              const selected = selectedUser?.userId === candidate.userId;
              return (
                <li
                  key={candidate.userId}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar className="h-8 w-8 shrink-0">
                      {candidate.avatar ? <AvatarImage src={candidate.avatar} alt={name} /> : null}
                      <AvatarFallback className="text-xs font-medium">
                        {name.trim().charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-primary">{name}</p>
                      <p className="truncate text-caption text-muted-foreground">
                        @{candidate.username}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={selected ? "default" : "outline"}
                    onClick={() => setSelectedUser(candidate)}
                  >
                    {selected ? "已选择" : "选择"}
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : null}

        {selectedUser ? (
          <div className="space-y-3 rounded-lg border border-border/70 bg-muted/30 p-3.5">
            <p className="text-sm font-medium text-primary">
              邀请对象：{selectedUser.displayName || selectedUser.username} (@{selectedUser.username})
            </p>
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="邀请附言（可选）"
              aria-label="邀请附言"
              rows={2}
              maxLength={300}
            />
            <div className="flex gap-2">
              <Button type="button" size="sm" disabled={sending} onClick={() => void handleSendInvite()}>
                {sending ? "发送中…" : "发送邀请"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectedUser(null)}
                disabled={sending}
              >
                取消
              </Button>
            </div>
          </div>
        ) : null}

        {feedback ? (
          <p
            role={feedback.kind === "error" ? "alert" : "status"}
            className={
              feedback.kind === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"
            }
          >
            {feedback.text}
          </p>
        ) : null}
      </div>

      <div className="rounded-card border border-border/70 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-primary">站外邀请链接</p>
            <p className="mt-0.5 text-meta text-muted-foreground">
              生成带有效期与使用次数上限的分享链接，星友登录后可直接加入星系。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={inviteSubmitting}
            onClick={() => {
              setInviteSubmitting(true);
              void galaxiesApi
                .createLinkInvite(slug, { maxUses: 10, expiresInHours: 168 })
                .then((created) => {
                  setInvites((current) => [created, ...current]);
                  if (created.token && typeof navigator !== "undefined" && navigator.clipboard) {
                    const url = `${window.location.origin}/galaxy-invites/${created.token}`;
                    void navigator.clipboard.writeText(url).catch(() => {});
                  }
                })
                .catch(() => {})
                .finally(() => setInviteSubmitting(false));
            }}
          >
            {inviteSubmitting ? "生成中…" : "生成邀请链接"}
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-h3 text-primary">邀请记录</h3>
        {loadingInvites ? (
          <PageState kind="loading" />
        ) : invites.length === 0 ? (
          <PageState kind="empty" title="暂无邀请记录" description="发出站内邀请后会显示在这里。" />
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border/70 bg-card">
            {invites.map((item) => {
              const isLink = item.inviteType === "LINK";
              const targetName = isLink
                ? "站外邀请链接"
                : item.inviteeDisplayName || item.inviteeUsername || "星友";
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-primary">{targetName}</span>
                      <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-caption text-muted-foreground">
                        {statusLabel[item.status] ?? item.status}
                      </span>
                      {isLink ? (
                        <span className="text-caption tabular-nums text-muted-foreground">
                          已用 {item.usedCount ?? 0} / {item.maxUses ?? 1} 次
                        </span>
                      ) : null}
                      {formatRelativeTime(item.createdAt) ? (
                        <span className="text-caption tabular-nums text-muted-foreground">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      ) : null}
                    </div>
                    {item.note ? (
                      <p className="mt-1 text-meta text-muted-foreground">{item.note}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {isLink && item.token && item.status === "PENDING" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (typeof navigator !== "undefined" && navigator.clipboard && item.token) {
                            const url = `${window.location.origin}/galaxy-invites/${item.token}`;
                            void navigator.clipboard.writeText(url).catch(() => {});
                          }
                        }}
                      >
                        复制链接
                      </Button>
                    ) : null}
                    {item.status === "PENDING" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={revokingId === item.id}
                        onClick={() => void handleRevoke(item.id)}
                      >
                        撤销
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function GalaxySettingsPanel({
  galaxy,
  onSaved,
}: {
  galaxy: GalaxySummary;
  onSaved: () => void;
}) {
  const [name, setName] = useState(galaxy.name);
  const [description, setDescription] = useState(galaxy.description ?? "");
  const [coverUrl, setCoverUrl] = useState<string | null>(galaxy.coverUrl ?? null);
  const [joinMode, setJoinMode] = useState<"OPEN" | "APPROVAL">(
    galaxy.joinMode === "APPROVAL" ? "APPROVAL" : "OPEN",
  );
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleCoverChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingCover(true);
    setFeedback(null);
    try {
      const uploaded = await filesApi.uploadGalaxyCover(file, galaxy.id);
      setCoverUrl(uploaded.url);
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.problem.detail : "封面上传失败，请稍后重试。",
      });
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFeedback({ kind: "error", text: "星系名称不能为空。" });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await galaxiesApi.update(galaxy.slug, {
        name: trimmedName,
        description: description.trim() ? description.trim() : null,
        coverUrl,
        joinMode,
      });
      setFeedback({ kind: "ok", text: "星系设置已保存。" });
      onSaved();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.problem.detail : "保存失败，请稍后重试。",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSave(event)}
      className="space-y-5 rounded-card border border-border/70 bg-card p-5"
    >
      <div className="space-y-2">
        <label htmlFor="galaxy-settings-name" className="block text-meta font-semibold">
          星系名称
        </label>
        <Input
          id="galaxy-settings-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={64}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="galaxy-settings-description" className="block text-meta font-semibold">
          星系简介
        </label>
        <Textarea
          id="galaxy-settings-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="一句话介绍这个星系关注什么方向"
          rows={3}
          maxLength={512}
        />
      </div>

      <div className="space-y-2">
        <span className="block text-meta font-semibold">星系封面</span>
        <div className="flex flex-wrap items-center gap-4">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={`${name} 封面`}
              className="h-20 w-32 rounded-lg border border-border/60 object-cover"
            />
          ) : (
            <GalaxyVisual
              stableKey={galaxy.slug}
              official={galaxy.official}
              variant="masthead"
              className="h-20 w-32"
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => void handleCoverChange(event)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadingCover}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {uploadingCover ? "上传中…" : "上传封面"}
            </Button>
            {coverUrl ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCoverUrl(null)}
              >
                移除封面
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-meta font-semibold">入群方式</span>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={joinMode === "OPEN" ? "default" : "outline"}
            className="rounded-full"
            onClick={() => setJoinMode("OPEN")}
          >
            直接加入
          </Button>
          <Button
            type="button"
            size="sm"
            variant={joinMode === "APPROVAL" ? "default" : "outline"}
            className="rounded-full"
            onClick={() => setJoinMode("APPROVAL")}
          >
            需审核加入
          </Button>
        </div>
      </div>

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={feedback.kind === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"}
        >
          {feedback.text}
        </p>
      ) : null}

      <div>
        <Button type="submit" disabled={saving || uploadingCover}>
          {saving ? "保存中…" : "保存设置"}
        </Button>
      </div>
    </form>
  );
}
