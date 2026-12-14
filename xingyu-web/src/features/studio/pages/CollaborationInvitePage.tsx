import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Copy, Link2, Plus, RotateCcw, Trash2, Users } from "lucide-react";
import { articlesApi } from "@/api/articles/articles.api";
import type { MyArticleSummary } from "@/api/articles/articles.types";
import { ApiError } from "@/api/client";
import { collaborationApi } from "@/api/collaboration/collaboration.api";
import type {
  CollaborationInvite,
  CollaborationParticipant,
} from "@/api/collaboration/collaboration.types";
import { seriesApi } from "@/api/series/series.api";
import type { SeriesSummary } from "@/api/series/series.types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StudioSettingsSubTabs } from "@/features/studio/components/StudioSubTabs";
import { cn } from "@/lib/cn";
import {
  ACCEPTANCE_BOUNDARY_NOTE,
  INVITE_NOTE_MAX_LENGTH,
  absoluteInviteUrl,
  formatExpiry,
  normalizeNote,
} from "../collaboration-invite";

const PREVIEW_LIMIT = 3;

type ListModalKind = "invites" | "editors" | "hosts";

const EXPIRY_OPTIONS = [
  { days: 1, label: "1 天" },
  { days: 3, label: "3 天" },
  { days: 7, label: "7 天" },
  { days: 30, label: "30 天" },
] as const;

function targetTypeLabel(targetType?: string): string {
  if (targetType === "ARTICLE") return "文章";
  if (targetType === "SERIES") return "星册";
  return "空间";
}

function targetEditHref(targetType?: string, targetId?: string): string | null {
  if (!targetId) return null;
  if (targetType === "ARTICLE") return `/studio/content/${encodeURIComponent(targetId)}`;
  if (targetType === "SERIES") return `/studio/series/${encodeURIComponent(targetId)}/articles`;
  return null;
}

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.problem.detail?.trim() || fallback;
  }
  return fallback;
}

export function CollaborationInvitePage() {
  const [invites, setInvites] = useState<CollaborationInvite[]>([]);
  const [editors, setEditors] = useState<CollaborationParticipant[]>([]);
  const [hosts, setHosts] = useState<CollaborationParticipant[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  /* 复制失败必须说出来：剪贴板在非安全上下文/被拒绝时是静默失败的。 */
  const [copyError, setCopyError] = useState<string | null>(null);
  const [listModal, setListModal] = useState<ListModalKind | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [targetType, setTargetType] = useState<"ARTICLE" | "SERIES">("ARTICLE");
  const [targetId, setTargetId] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<number>(7);
  const [note, setNote] = useState("");
  const [articles, setArticles] = useState<MyArticleSummary[]>([]);
  const [seriesList, setSeriesList] = useState<SeriesSummary[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<CollaborationInvite | null>(null);
  const pendingRef = useRef(false);

  const loadAll = useCallback(async () => {
    const [nextInvites, nextEditors, nextHosts] = await Promise.all([
      collaborationApi.listActiveInvites(),
      collaborationApi.listEditors(),
      collaborationApi.listHosts(),
    ]);
    setInvites(nextInvites);
    setEditors(nextEditors);
    setHosts(nextHosts);
  }, []);

  useEffect(() => {
    let active = true;
    void loadAll().catch(() => {
      if (!active) return;
      setInvites([]);
      setEditors([]);
      setHosts([]);
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const openCreateModal = useCallback(() => {
    setCreateError(null);
    setCopyError(null);
    setCreatedInvite(null);
    setNote("");
    setExpiresInDays(7);
    setModalOpen(true);

    void Promise.all([articlesApi.listMine(), seriesApi.listMine()])
      .then(([myArticles, mySeries]) => {
        const ownedArticles = myArticles.filter((a) => a.collaborationRole !== "EDITOR");
        const ownedSeries = mySeries.filter((s) => s.collaborationRole !== "EDITOR");
        setArticles(ownedArticles);
        setSeriesList(ownedSeries);
        setTargetId((prev) => {
          if (targetType === "ARTICLE") {
            return ownedArticles.some((a) => a.id === prev) ? prev : (ownedArticles[0]?.id ?? "");
          }
          return ownedSeries.some((s) => s.id === prev) ? prev : (ownedSeries[0]?.id ?? "");
        });
      })
      .catch(() => {
        // Keep modal usable even if one list fails.
      });
  }, [targetType]);

  const handleTargetTypeChange = (nextType: "ARTICLE" | "SERIES") => {
    setTargetType(nextType);
    if (nextType === "ARTICLE") {
      setTargetId(articles[0]?.id ?? "");
    } else {
      setTargetId(seriesList[0]?.id ?? "");
    }
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pendingRef.current) return;
    if (!targetId) {
      setCreateError(targetType === "ARTICLE" ? "请先选择一篇文章" : "请先选择一本星册");
      return;
    }
    pendingRef.current = true;
    setCreating(true);
    setCreateError(null);
    try {
      const invite = await collaborationApi.createInvite({
        targetType,
        targetId,
        expiresInDays,
        note: normalizeNote(note),
      });
      setCreatedInvite(invite);
      setInvites((prev) => [invite, ...prev]);
    } catch (error) {
      setCreateError(describeError(error, "创建协作邀请失败，请稍后重试。"));
    } finally {
      pendingRef.current = false;
      setCreating(false);
    }
  };

  const copyUrl = async (invite: CollaborationInvite) => {
    const url = absoluteInviteUrl(invite.inviteUrl, window.location.origin);
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invite.id);
      setTimeout(() => setCopiedId((cur) => (cur === invite.id ? null : cur)), 2000);
    } catch {
      setCopiedId(null);
      setCopyError("复制失败，请手动选中链接复制。");
    }
  };

  const handleResetInvite = async (inviteId: string) => {
    const next = await collaborationApi.resetInviteById(inviteId);
    setInvites((prev) => [next, ...prev.filter((item) => item.id !== inviteId)]);
  };

  const handleRevokeInvite = async (inviteId: string) => {
    await collaborationApi.revokeInvite(inviteId);
    setInvites((prev) => prev.filter((item) => item.id !== inviteId));
  };

  const removeEditor = async (member: CollaborationParticipant) => {
    await collaborationApi.removeEditor(member.id ?? member.userId);
    setEditors((current) =>
      current.filter((item) => (item.id ?? item.userId) !== (member.id ?? member.userId)),
    );
  };

  const leaveHost = async (host: CollaborationParticipant) => {
    await collaborationApi.leaveHost(host.id ?? host.userId);
    setHosts((current) =>
      current.filter((item) => (item.id ?? item.userId) !== (host.id ?? host.userId)),
    );
  };

  const currentOptions =
    targetType === "ARTICLE"
      ? articles.map((a) => ({ id: a.id, title: a.title?.trim() || "未命名文章" }))
      : seriesList.map((s) => ({ id: s.id, title: s.title?.trim() || "未命名星册" }));

  const renderInviteRow = (invite: CollaborationInvite) => (
    <li
      key={invite.id}
      className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption text-muted-foreground">
            {targetTypeLabel(invite.targetType)}
          </span>
          <span className="truncate text-meta font-medium text-primary">
            {invite.targetTitle}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
          {invite.note ? <span>备注：{invite.note}</span> : null}
          {formatExpiry(invite.expiresAt) ? (
            <span>有效期至 {formatExpiry(invite.expiresAt)}</span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1"
          onClick={() => void copyUrl(invite)}
        >
          <Copy className="h-3.5 w-3.5" aria-hidden />
          {copiedId === invite.id ? "已复制" : "复制链接"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1"
          onClick={() => void handleResetInvite(invite.id)}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          重置
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1 text-destructive hover:text-destructive"
          onClick={() => void handleRevokeInvite(invite.id)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
          撤销
        </Button>
      </div>
    </li>
  );

  const renderEditorRow = (member: CollaborationParticipant) => {
    const key = member.id ?? `${member.userId}-${member.targetId ?? ""}`;
    return (
      <li
        key={key}
        className="flex items-center justify-between gap-3 py-2.5 text-meta first:pt-0 last:pb-0"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-foreground">
            {member.displayName.trim() || member.username}
          </p>
          <p className="mt-0.5 truncate text-caption text-muted-foreground">
            {targetTypeLabel(member.targetType)} · {member.targetTitle || "全空间草稿"}
            {member.note ? ` · ${member.note}` : ""}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => void removeEditor(member)}
        >
          移除
        </Button>
      </li>
    );
  };

  const renderHostRow = (host: CollaborationParticipant) => {
    const key = host.id ?? `${host.userId}-${host.targetId ?? ""}`;
    const editHref = targetEditHref(host.targetType, host.targetId);
    return (
      <li
        key={key}
        className="flex items-center justify-between gap-3 py-2.5 text-meta first:pt-0 last:pb-0"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-foreground">
            {host.targetTitle || "全空间草稿"}
          </p>
          <p className="mt-0.5 truncate text-caption text-muted-foreground">
            {targetTypeLabel(host.targetType)} · 来自{" "}
            {host.displayName.trim() || host.username}
            {host.note ? ` · ${host.note}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {editHref ? (
            <Link
              to={editHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              去编辑
            </Link>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => void leaveHost(host)}
          >
            退出
          </Button>
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* ── 顶卡：分段 Tab + 唯一主按钮 ──────────────────────────────── */}
      <section className="rounded-card border border-border/70 bg-card px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="sr-only">邀请协作</h1>
          <StudioSettingsSubTabs active="collaboration" />
          <Button type="button" size="sm" className="gap-1.5" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            新建协作邀请
          </Button>
        </div>
        {/*
         * 权限边界必须出现在「创建之前」：接受方拿到的是协作编辑权，
         * 送审与回收站仍归作者。先给这句话，再让人发链接。
         */}
        <p
          data-testid="collaboration-boundary"
          className="mt-3 rounded-control border border-border/60 bg-surface-sunken/50 px-3 py-2 text-caption leading-6 text-muted-foreground"
        >
          {ACCEPTANCE_BOUNDARY_NOTE}
        </p>
      </section>

      {/* ── 我发起的有效邀请 ──────────────────────────────────────────── */}
      <section className="flex flex-col gap-4 rounded-card border border-border/70 bg-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-muted-foreground" aria-hidden />
            <h2 className="text-meta font-semibold text-primary">待接受的邀请</h2>
            <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption tabular-nums text-muted-foreground">
              {invites.length}
            </span>
          </div>
          {invites.length > PREVIEW_LIMIT ? (
            <button
              type="button"
              onClick={() => setListModal("invites")}
              className="focus-ring rounded-sm text-caption text-muted-foreground transition-colors hover:text-foreground"
            >
              更多
            </button>
          ) : null}
        </div>
        {invites.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-sunken/80 text-muted-foreground">
              <Link2 className="h-4 w-4" aria-hidden />
            </div>
            <p className="text-meta text-muted-foreground">暂无进行中的邀请</p>
          </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {invites.slice(0, PREVIEW_LIMIT).map(renderInviteRow)}
            </ul>
          )}
          {copyError && !modalOpen ? (
            <p role="alert" className="text-caption text-destructive">
              {copyError}
            </p>
          ) : null}
        </section>

      {/* ── 下方两列白卡：我的协作者 & 我参与的协作 ───────────────────── */}
      <div className="grid gap-5 md:grid-cols-2">
        <section
          aria-labelledby="collaboration-editors"
          className="flex flex-col gap-4 rounded-card border border-border/70 bg-card p-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
              <h2 id="collaboration-editors" className="text-meta font-semibold text-primary">
                我的协作者
              </h2>
              <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption tabular-nums text-muted-foreground">
                {editors.length}
              </span>
            </div>
            {editors.length > PREVIEW_LIMIT ? (
              <button
                type="button"
                onClick={() => setListModal("editors")}
                className="focus-ring rounded-sm text-caption text-muted-foreground transition-colors hover:text-foreground"
              >
                更多
              </button>
            ) : null}
          </div>
          {editors.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-sunken/80 text-muted-foreground">
                <Users className="h-4 w-4" aria-hidden />
              </div>
              <p className="text-meta text-muted-foreground">暂无协作者</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {editors.slice(0, PREVIEW_LIMIT).map(renderEditorRow)}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="collaboration-hosts"
          className="flex flex-col gap-4 rounded-card border border-border/70 bg-card p-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden />
              <h2 id="collaboration-hosts" className="text-meta font-semibold text-primary">
                我参与的协作
              </h2>
              <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption tabular-nums text-muted-foreground">
                {hosts.length}
              </span>
            </div>
            {hosts.length > PREVIEW_LIMIT ? (
              <button
                type="button"
                onClick={() => setListModal("hosts")}
                className="focus-ring rounded-sm text-caption text-muted-foreground transition-colors hover:text-foreground"
              >
                更多
              </button>
            ) : null}
          </div>
          {hosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-sunken/80 text-muted-foreground">
                <BookOpen className="h-4 w-4" aria-hidden />
              </div>
              <p className="text-meta text-muted-foreground">暂未参与他人作品</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {hosts.slice(0, PREVIEW_LIMIT).map(renderHostRow)}
            </ul>
          )}
        </section>
      </div>

      {/* ── 查看全部 Modal ────────────────────────────────────────────── */}
      <Dialog open={listModal !== null} onOpenChange={(open) => { if (!open) setListModal(null); }}>
        <DialogContent className="max-w-lg rounded-xl bg-card">
          <DialogTitle className="text-primary">
            {listModal === "invites"
              ? `待接受的邀请 (${invites.length})`
              : listModal === "editors"
                ? `我的协作者 (${editors.length})`
                : `我参与的协作 (${hosts.length})`}
          </DialogTitle>
          <div className="max-h-[60vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ul className="divide-y divide-border/60">
              {listModal === "invites"
                ? invites.map(renderInviteRow)
                : listModal === "editors"
                  ? editors.map(renderEditorRow)
                  : hosts.map(renderHostRow)}
            </ul>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setListModal(null)}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 新建协作邀请 Modal ──────────────────────────────────────── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md rounded-xl bg-card" data-testid="collaboration-result">
          <DialogTitle className="text-primary">
            {createdInvite ? "邀请链接已生成" : "新建协作邀请"}
          </DialogTitle>

          {createdInvite ? (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-meta">
                  <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption text-muted-foreground">
                    {targetTypeLabel(createdInvite.targetType)}
                  </span>
                  <span className="font-medium text-primary">{createdInvite.targetTitle}</span>
                </div>
                <code
                  data-testid="collaboration-link"
                  className="block break-all rounded-control border border-border bg-surface-sunken/50 px-3 py-2 font-mono text-caption text-foreground"
                >
                  {absoluteInviteUrl(createdInvite.inviteUrl, window.location.origin)}
                </code>
                {formatExpiry(createdInvite.expiresAt) ? (
                  <p className="text-caption text-muted-foreground">
                    有效期至 {formatExpiry(createdInvite.expiresAt)}
                  </p>
                ) : null}
              </div>
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                  关闭
                </Button>
                <Button
                  type="button"
                  size="sm"
                  data-testid="collaboration-copy"
                  onClick={() => void copyUrl(createdInvite)}
                >
                  {copiedId === createdInvite.id ? "已复制" : "复制链接"}
                </Button>
              </DialogFooter>
              {/*
               * 生成链接这一刻才是真正要把链接发出去的时点，边界说明在这里
               * 再说一次，而不是只留在页首。
               */}
              <p
                data-testid="collaboration-boundary-result"
                className="rounded-control border border-border/60 bg-surface-sunken/50 px-3 py-2 text-caption leading-6 text-muted-foreground"
              >
                {ACCEPTANCE_BOUNDARY_NOTE}
              </p>
              {copyError ? (
                <p
                  data-testid="collaboration-copy-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {copyError}
                </p>
              ) : null}
            </>
          ) : (
            <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-meta font-medium text-foreground">协作对象</span>
                <div className="inline-flex w-fit rounded-pill border border-border bg-surface-sunken/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange("ARTICLE")}
                    className={cn(
                      "rounded-pill px-3 py-1 text-caption font-medium transition-colors",
                      targetType === "ARTICLE"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    文章 / 草稿
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTargetTypeChange("SERIES")}
                    className={cn(
                      "rounded-pill px-3 py-1 text-caption font-medium transition-colors",
                      targetType === "SERIES"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    星册
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="collab-target" className="text-meta font-medium text-foreground">
                  {targetType === "ARTICLE" ? "选择文章" : "选择星册"}
                </label>
                {currentOptions.length === 0 ? (
                  <div className="flex h-9 items-center rounded-control border border-border/70 bg-surface-sunken/50 px-3 text-meta text-muted-foreground">
                    {targetType === "ARTICLE" ? "暂无可选文章" : "暂无可选星册"}
                  </div>
                ) : (
                  <Select value={targetId} onValueChange={setTargetId}>
                    <SelectTrigger
                      id="collab-target"
                      className="h-9 rounded-control bg-card text-meta shadow-none"
                    >
                      <SelectValue placeholder={targetType === "ARTICLE" ? "选择文章" : "选择星册"} />
                    </SelectTrigger>
                    <SelectContent className="z-[100]">
                      {currentOptions.map((opt) => (
                        <SelectItem key={opt.id} value={opt.id}>
                          {opt.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-meta font-medium text-foreground">有效期</span>
                <div className="flex flex-wrap gap-1.5">
                  {EXPIRY_OPTIONS.map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => setExpiresInDays(opt.days)}
                      className={cn(
                        "rounded-chip border px-3 py-1 text-caption transition-colors",
                        expiresInDays === opt.days
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="collaboration-note" className="text-meta font-medium text-foreground">
                  备注 / 缘由（可选）
                </label>
                <Input
                  id="collaboration-note"
                  data-testid="collaboration-note"
                  value={note}
                  maxLength={INVITE_NOTE_MAX_LENGTH}
                  disabled={creating}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="说明协作内容或邀请缘由…"
                />
              </div>

              {createError ? (
                <p role="alert" className="text-caption text-destructive">
                  {createError}
                </p>
              ) : null}

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={creating}
                  onClick={() => setModalOpen(false)}
                >
                  取消
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  data-testid="collaboration-create"
                  disabled={creating || currentOptions.length === 0}
                >
                  {creating ? "生成中…" : "生成链接"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
