import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/api/client";
import { sessionsApi } from "@/api/settings/sessions.api";
import type { SessionSummary } from "@/api/settings/sessions.types";
import { PageState } from "@/components/shared/PageState";
import { PageSection } from "@/components/shared/PageSection";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/*
 * 登录会话区块（2026-11-28）。
 *
 * 从 /settings/sessions 独立页抽成可复用 section，原因是会话管理属于「隐私」范畴：
 * 谁能看到你的关注（隐私）与谁正登录着你的账号（会话）是同一类问题，两个导航项
 * 没有必要。导航因此精简为 7 项，本区块由 SettingsPrivacyPage 直接渲染。
 *
 * 安全规则与 data-testid 全部原样保留（见旧 SettingsSessionsPage 的注释）：
 *   - 当前会话不提供退出控件（后端会接受并立刻让本次请求 401）。
 *   - 两个破坏性动作都要显式行内确认，不用 window.confirm。
 *   - 已撤销的行由 API 层过滤。
 */
type LoadState = "loading" | "error" | "ready";

/** Default visible rows. A long device list is a scan, not a census. */
const PREVIEW_LIMIT = 5;

function formatInstant(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", { hour12: false });
}

export function SessionsSection() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [reloadKey, setReloadKey] = useState(0);

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [pendingRevokeId, setPendingRevokeId] = useState<string | null>(null);
  const [confirmingOthers, setConfirmingOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    setActionError(null);
    setPendingRevokeId(null);
    setConfirmingOthers(false);
    sessionsApi
      .list()
      .then((list) => {
        if (!active) return;
        // 当前会话排在最前：它是读者要找的那一行，也是唯一不能操作的那一行。
        setSessions([...list].sort((a, b) => Number(b.current) - Number(a.current)));
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const revoke = useCallback(async (sessionId: string) => {
    setBusy(true);
    setActionError(null);
    try {
      await sessionsApi.revoke(sessionId);
      setPendingRevokeId(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.problem.detail : "退出会话失败，请稍后重试。",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const revokeOthers = useCallback(async () => {
    setBusy(true);
    setActionError(null);
    try {
      await sessionsApi.revokeOthers();
      setConfirmingOthers(false);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.problem.detail : "退出其它会话失败，请稍后重试。",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const others = sessions.filter((session) => !session.current);
  const overflow = sessions.length > PREVIEW_LIMIT;
  const visibleSessions = expanded || !overflow ? sessions : sessions.slice(0, PREVIEW_LIMIT);

  return (
    <PageSection
      id="settings-sessions-heading"
      title="登录会话"
      count={loadState === "ready" ? sessions.length : undefined}
      description="当前账号仍有效的登录会话。发现不认识的设备时，请及时退出该会话并前往「设置 → 密码」修改密码。"
    >
      {loadState === "loading" ? <PageState kind="loading" /> : null}

      {loadState === "error" ? (
        <div className="flex flex-col gap-4">
          <PageState kind="error" title="登录会话加载失败" description="请稍后重试。" />
          <div>
            <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
              重新加载
            </Button>
          </div>
        </div>
      ) : null}

      {loadState === "ready" ? (
        <>
          {actionError ? (
            <p
              role="alert"
              data-testid="sessions-action-error"
              className="mb-3 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-2.5 text-meta text-destructive"
            >
              {actionError}
            </p>
          ) : null}

          {sessions.length === 0 ? (
            <PageState kind="empty" title="暂无登录会话" />
          ) : (
            <div className="overflow-hidden rounded-card border border-border/70 bg-card">
              {others.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-surface-sunken/40 px-4 py-3">
                  {confirmingOthers ? (
                    <>
                      <span className="text-meta text-foreground">
                        确认退出其它 {others.length} 个会话？当前会话会保留。
                      </span>
                      <span className="flex items-center gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={busy}
                          data-testid="sessions-revoke-others-confirm"
                          onClick={() => void revokeOthers()}
                        >
                          确认退出
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmingOthers(false)}
                        >
                          取消
                        </Button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-meta text-muted-foreground">
                        还有 {others.length} 个其它设备处于登录状态。
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        data-testid="sessions-revoke-others"
                        disabled={busy}
                        onClick={() => setConfirmingOthers(true)}
                      >
                        退出其它所有会话
                      </Button>
                    </>
                  )}
                </div>
              ) : null}

              {/*
                四列共用轨道：设备 / 最近活跃 / 过期 / 动作。单元格水平居中，
                窄屏仍单列左对齐。
              */}
              <ul
                data-testid="sessions-list"
                className="grid list-none grid-cols-1 divide-y divide-border/60 p-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(5.5rem,auto)]"
              >
                {visibleSessions.map((session) => (
                  <li
                    key={session.sessionId}
                    data-testid={`session-${session.sessionId}`}
                    className={cn(
                      "col-span-full grid grid-cols-1 items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-subgrid sm:justify-items-center sm:text-center",
                      session.current && "bg-accent-soft/40",
                    )}
                  >
                    <span className="flex min-w-0 flex-wrap items-center justify-center gap-2">
                      <span className="font-medium text-primary">{session.deviceLabel}</span>
                      {session.current ? (
                        <Badge data-testid="session-current-badge">当前会话</Badge>
                      ) : null}
                    </span>

                    <p
                      data-testid="session-last-active"
                      className="flex flex-wrap items-baseline justify-center gap-x-1.5 text-meta"
                    >
                      <span className="text-caption text-muted-foreground">最近活跃</span>
                      <span className="tabular-nums whitespace-nowrap text-foreground-soft">
                        {formatInstant(session.lastActiveAt)}
                      </span>
                    </p>

                    <p
                      data-testid="session-expires"
                      className="flex flex-wrap items-baseline justify-center gap-x-1.5 text-meta"
                    >
                      <span className="text-caption text-muted-foreground">过期</span>
                      <span className="tabular-nums whitespace-nowrap text-foreground-soft">
                        {formatInstant(session.expiresAt)}
                      </span>
                    </p>

                    <span className="flex justify-center">
                      {!session.current ? (
                        pendingRevokeId === session.sessionId ? (
                          <span className="flex flex-wrap items-center justify-center gap-2">
                            <span className="text-meta text-foreground">确认退出该会话？</span>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={busy}
                              data-testid={`session-revoke-confirm-${session.sessionId}`}
                              onClick={() => void revoke(session.sessionId)}
                            >
                              确认退出
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setPendingRevokeId(null)}
                            >
                              取消
                            </Button>
                          </span>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            data-testid={`session-revoke-${session.sessionId}`}
                            onClick={() => setPendingRevokeId(session.sessionId)}
                          >
                            退出该会话
                          </Button>
                        )
                      ) : (
                        <span className="text-meta text-muted-foreground">—</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              {overflow ? (
                <div className="border-t border-border/60 px-4 py-2.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-muted-foreground"
                    data-testid="sessions-expand"
                    onClick={() => setExpanded((open) => !open)}
                  >
                    {expanded
                      ? "收起"
                      : `查看更多（还有 ${sessions.length - PREVIEW_LIMIT} 个）`}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </PageSection>
  );
}
