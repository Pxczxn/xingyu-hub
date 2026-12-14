import { useCallback, useEffect, useMemo, useState } from "react";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type {
  GalaxyAuditLog,
  GalaxyContentSubmission,
  GalaxyJoinRequest,
  GalaxyMember,
  GalaxyMemberBan,
  GalaxyWorkbenchOverview,
} from "@/api/galaxies/galaxies.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRelativeTime } from "@/lib/relative-time";
import {
  galaxyAuditActionLabel,
  galaxyAuditTargetLabel,
  galaxyContentTypeLabel,
  galaxyMemberRoleLabel,
  galaxySubmissionStatusLabel,
} from "../galaxy-labels";
import { GalaxyWorkbenchShell } from "./GalaxyWorkbenchShell";
import { WorkbenchNotice } from "./WorkbenchNotice";
import { describeActionError } from "./workbench-errors";

export function GalaxyWorkbenchGovernancePage() {
  return (
    <GalaxyWorkbenchShell>
      {({ overview, refresh }) => <GovernancePanel overview={overview} onChanged={refresh} />}
    </GalaxyWorkbenchShell>
  );
}

type Notice = { tone: "success" | "error" | "info"; text: string } | null;
type RejectTarget = { kind: "join" | "submission"; id: string } | null;

/** `onChanged` 让审批后概览上的「待审」计数跟着变，而不是停在旧数字。 */
function GovernancePanel({
  overview,
  onChanged,
}: {
  overview: GalaxyWorkbenchOverview;
  onChanged: () => void;
}) {
  const slug = overview.slug;
  const canManageMembers = overview.capabilities.includes("member:manage");
  const canManageAdmin = overview.capabilities.includes("role:manage_admin");
  const canCurate = overview.capabilities.includes("content:curate");

  const [members, setMembers] = useState<GalaxyMember[]>([]);
  const [bans, setBans] = useState<GalaxyMemberBan[]>([]);
  const [logs, setLogs] = useState<GalaxyAuditLog[]>([]);
  const [joinRequests, setJoinRequests] = useState<GalaxyJoinRequest[]>([]);
  const [submissions, setSubmissions] = useState<GalaxyContentSubmission[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RejectTarget>(null);
  const [rejectReason, setRejectReason] = useState("");

  const reloadQueues = useCallback(() => {
    if (canManageMembers) {
      void galaxiesApi
        .listJoinRequests(slug, 20)
        .then((rows) => setJoinRequests(rows.filter((row) => row.status === "PENDING")))
        .catch((err: unknown) => setNotice({ tone: "error", text: describeActionError(err) }));
    }
    if (canCurate) {
      void galaxiesApi
        .listContentSubmissions(slug, 20)
        .then((rows) => setSubmissions(rows.filter((row) => row.status === "PENDING")))
        .catch((err: unknown) => setNotice({ tone: "error", text: describeActionError(err) }));
    }
  }, [slug, canManageMembers, canCurate]);

  useEffect(() => {
    let active = true;
    void galaxiesApi
      .listMembers(slug, 100)
      .then((rows) => {
        if (active) setMembers(rows);
      })
      .catch((err: unknown) => {
        if (active) setNotice({ tone: "error", text: describeActionError(err) });
      });
    if (canManageMembers) {
      void galaxiesApi
        .listBans(slug, 50)
        .then((rows) => {
          if (active) setBans(rows);
        })
        .catch((err: unknown) => {
          if (active) setNotice({ tone: "error", text: describeActionError(err) });
        });
    }
    void galaxiesApi
      .listAuditLogs(slug, 50)
      .then((rows) => {
        if (active) setLogs(rows);
      })
      .catch((err: unknown) => {
        if (active) setNotice({ tone: "error", text: describeActionError(err) });
      });
    return () => {
      active = false;
    };
  }, [slug, canManageMembers]);

  useEffect(() => {
    reloadQueues();
  }, [reloadQueues]);

  const memberName = useMemo(() => {
    const byId = new Map(members.map((member) => [member.userId, member]));
    return (userId: string): string => {
      const member = byId.get(userId);
      return member?.displayName || member?.username || userId;
    };
  }, [members]);

  async function runAction(
    id: string,
    action: () => Promise<void>,
    successText: string,
    onSuccess?: () => void,
  ) {
    setBusyId(id);
    setNotice(null);
    try {
      await action();
      onSuccess?.();
      setNotice({ tone: "success", text: successText });
    } catch (err: unknown) {
      setNotice({ tone: "error", text: describeActionError(err) });
    } finally {
      setBusyId(null);
    }
  }

  function handleRoleChange(userId: string, role: string) {
    void runAction(
      userId,
      () => galaxiesApi.updateMemberRoleV2(slug, userId, role),
      "成员角色已更新。",
      () => setMembers((prev) => prev.map((m) => (m.userId === userId ? { ...m, role } : m))),
    );
  }

  function handleUnban(userId: string) {
    void runAction(
      userId,
      () => galaxiesApi.unbanMember(slug, userId),
      "已解除拉黑。",
      () => setBans((prev) => prev.filter((b) => b.userId !== userId)),
    );
  }

  function handleApproveJoin(request: GalaxyJoinRequest) {
    void runAction(
      request.id,
      () => galaxiesApi.approveJoinRequest(slug, request.id),
      `已通过 ${request.applicantDisplayName || request.applicantUsername || "该用户"} 的入群申请。`,
      () => {
        setJoinRequests((prev) => prev.filter((row) => row.id !== request.id));
        onChanged();
      },
    );
  }

  function handleRejectJoin(request: GalaxyJoinRequest) {
    const reason = rejectReason.trim();
    void runAction(
      request.id,
      () => galaxiesApi.rejectJoinRequest(slug, request.id, reason || undefined),
      "已驳回该入群申请。",
      () => {
        setJoinRequests((prev) => prev.filter((row) => row.id !== request.id));
        closeReject();
        onChanged();
      },
    );
  }

  function handleApproveSubmission(submission: GalaxyContentSubmission) {
    void runAction(
      submission.id,
      () => galaxiesApi.approveContentSubmission(slug, submission.id),
      "已通过该投稿，作品进入星系内容。",
      () => {
        setSubmissions((prev) => prev.filter((row) => row.id !== submission.id));
        onChanged();
      },
    );
  }

  function handleRejectSubmission(submission: GalaxyContentSubmission) {
    const reason = rejectReason.trim();
    if (!reason) return;
    void runAction(
      submission.id,
      () => galaxiesApi.rejectContentSubmission(slug, submission.id, reason),
      "已驳回该投稿。",
      () => {
        setSubmissions((prev) => prev.filter((row) => row.id !== submission.id));
        closeReject();
        onChanged();
      },
    );
  }

  function openReject(kind: "join" | "submission", id: string) {
    setRejectTarget({ kind, id });
    setRejectReason("");
    setNotice(null);
  }

  function closeReject() {
    setRejectTarget(null);
    setRejectReason("");
  }

  const rejectReasonRequired = rejectTarget?.kind === "submission";

  return (
    <div className="space-y-6">
      {notice ? <WorkbenchNotice tone={notice.tone}>{notice.text}</WorkbenchNotice> : null}

      {canManageMembers ? (
        <section className="rounded-card border border-border/70 bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-h2 text-primary">待审入群</h2>
            <span className="text-caption text-muted-foreground">{joinRequests.length} 条待处理</span>
          </div>
          {joinRequests.length === 0 ? (
            <p className="mt-3 text-meta text-muted-foreground">没有等待审核的入群申请。</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/60">
              {joinRequests.map((request) => (
                <li key={request.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-meta font-medium text-primary">
                        {request.applicantDisplayName || request.applicantUsername || "未知用户"}
                        {request.applicantUsername ? (
                          <span className="ml-2 text-caption text-muted-foreground">
                            @{request.applicantUsername}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-caption text-muted-foreground">
                        申请于 {formatRelativeTime(request.createdAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === request.id}
                        onClick={() => handleApproveJoin(request)}
                      >
                        通过
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === request.id}
                        onClick={() => openReject("join", request.id)}
                      >
                        驳回
                      </Button>
                    </div>
                  </div>
                  {request.message ? (
                    <p className="rounded-control bg-surface-sunken px-3 py-2 text-caption text-foreground-soft">
                      {request.message}
                    </p>
                  ) : null}
                  {rejectTarget?.kind === "join" && rejectTarget.id === request.id ? (
                    <RejectRow
                      reason={rejectReason}
                      onReasonChange={setRejectReason}
                      onCancel={closeReject}
                      onConfirm={() => handleRejectJoin(request)}
                      busy={busyId === request.id}
                      required={false}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {canCurate ? (
        <section className="rounded-card border border-border/70 bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-h2 text-primary">待审推荐</h2>
            <span className="text-caption text-muted-foreground">{submissions.length} 条待处理</span>
          </div>
          {submissions.length === 0 ? (
            <p className="mt-3 text-meta text-muted-foreground">没有等待审核的内容推荐。</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/60">
              {submissions.map((submission) => (
                <li key={submission.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-meta font-medium text-primary">
                        {submission.title || submission.objectId}
                        <span className="ml-2 text-caption text-muted-foreground">
                          {galaxyContentTypeLabel(submission.objectType)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-caption text-muted-foreground">
                        由 {submission.submitterName || "成员"} 推荐 ·{" "}
                        {formatRelativeTime(submission.createdAt)} ·{" "}
                        {galaxySubmissionStatusLabel(submission.status)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === submission.id}
                        onClick={() => handleApproveSubmission(submission)}
                      >
                        通过并上架
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === submission.id}
                        onClick={() => openReject("submission", submission.id)}
                      >
                        驳回
                      </Button>
                    </div>
                  </div>
                  {submission.note ? (
                    <p className="rounded-control bg-surface-sunken px-3 py-2 text-caption text-foreground-soft">
                      {submission.note}
                    </p>
                  ) : null}
                  {rejectTarget?.kind === "submission" && rejectTarget.id === submission.id ? (
                    <RejectRow
                      reason={rejectReason}
                      onReasonChange={setRejectReason}
                      onCancel={closeReject}
                      onConfirm={() => handleRejectSubmission(submission)}
                      busy={busyId === submission.id}
                      required={rejectReasonRequired}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="rounded-card border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-h2 text-primary">成员与角色</h2>
          <span className="text-caption text-muted-foreground">
            {members.length} 位成员 · 权限从高到低：创建者 / 管理员 / 编辑 / 成员
          </span>
        </div>
        <ul className="mt-3 divide-y divide-border/60">
          {members.map((member) => (
            <li key={member.userId} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-meta font-medium text-primary">
                  {member.displayName || member.username}
                  <span className="ml-2 text-caption text-muted-foreground">@{member.username}</span>
                </p>
                <p className="mt-0.5 text-caption text-muted-foreground">
                  加入于 {formatRelativeTime(member.joinedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-pill bg-surface-sunken px-2.5 py-0.5 text-caption text-foreground-soft">
                  {galaxyMemberRoleLabel(member.role)}
                </span>
                {canManageMembers && member.role !== "OWNER" ? (
                  <select
                    aria-label={`调整 ${member.displayName || member.username} 的角色`}
                    value={member.role === "MEMBER" ? "AUTHOR" : member.role}
                    disabled={busyId === member.userId}
                    onChange={(event) => handleRoleChange(member.userId, event.target.value)}
                    className="rounded-control border border-border/70 bg-surface-sunken px-2 py-1 text-caption"
                  >
                    <option value="AUTHOR">{galaxyMemberRoleLabel("AUTHOR")}</option>
                    <option value="EDITOR">{galaxyMemberRoleLabel("EDITOR")}</option>
                    {canManageAdmin ? (
                      <option value="ADMIN">{galaxyMemberRoleLabel("ADMIN")}</option>
                    ) : null}
                  </select>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {canManageMembers ? (
        <section className="rounded-card border border-border/70 bg-card p-5">
          <h2 className="text-h2 text-primary">拉黑名单</h2>
          {bans.length === 0 ? (
            <p className="mt-3 text-meta text-muted-foreground">当前没有生效中的拉黑记录。</p>
          ) : (
            <ul className="mt-3 divide-y divide-border/60">
              {bans.map((ban) => (
                <li key={ban.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-meta text-primary">{memberName(ban.userId)}</p>
                    <p className="mt-0.5 text-caption text-muted-foreground">
                      {ban.reason}
                      {ban.expiresAt ? ` · 至 ${formatRelativeTime(ban.expiresAt)} 到期` : " · 永久"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === ban.userId}
                    onClick={() => handleUnban(ban.userId)}
                  >
                    解除拉黑
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="rounded-card border border-border/70 bg-card p-5">
        <h2 className="text-h2 text-primary">操作审计日志</h2>
        {logs.length === 0 ? (
          <p className="mt-3 text-meta text-muted-foreground">暂无审计记录。</p>
        ) : (
          <ul className="mt-3 divide-y divide-border/60">
            {logs.map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-caption"
              >
                <span className="font-medium text-primary">{galaxyAuditActionLabel(log.action)}</span>
                <span className="text-muted-foreground">
                  {log.targetType.toUpperCase() === "USER"
                    ? memberName(log.targetId)
                    : galaxyAuditTargetLabel(log.targetType)}
                  {log.reason ? ` · ${log.reason}` : ""}
                </span>
                <span className="text-muted-foreground">{formatRelativeTime(log.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function RejectRow({
  reason,
  onReasonChange,
  onCancel,
  onConfirm,
  busy,
  required,
}: {
  reason: string;
  onReasonChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
  required: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        maxLength={200}
        placeholder={required ? "驳回理由（必填，会告知推荐人）" : "驳回理由（可选，会告知申请人）"}
        aria-label="驳回理由"
        className="min-w-[12rem] flex-1"
      />
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={busy || (required && !reason.trim())}
        onClick={onConfirm}
      >
        确认驳回
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
        取消
      </Button>
    </div>
  );
}
