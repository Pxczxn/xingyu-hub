import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError } from "@/api/client";
import { collaborationApi } from "@/api/collaboration/collaboration.api";
import type {
  CollaborationAcceptResult,
  CollaborationInviteResolve,
} from "@/api/collaboration/collaboration.types";
import { PageState } from "@/components/shared/PageState";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatExpiry, inviterDisplayName, inviteProblem } from "../collaboration-invite";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "invalid"; message: string }
  | { kind: "missing" }
  | { kind: "ready"; invite: CollaborationInviteResolve };

type DecisionState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "accepted"; result: CollaborationAcceptResult }
  | { kind: "declined" }
  | { kind: "failed"; message: string };

function targetTypeLabel(targetType?: string): string {
  if (targetType === "ARTICLE") return "文章";
  if (targetType === "SERIES") return "星册";
  return "全空间草稿";
}

function targetEditHref(targetType?: string, targetId?: string): string {
  if (targetType === "ARTICLE" && targetId) return `/studio/content/${encodeURIComponent(targetId)}`;
  if (targetType === "SERIES" && targetId) return `/studio/series/${encodeURIComponent(targetId)}/articles`;
  return "/studio/content";
}

export function CollaborationAcceptPage() {
  const [params] = useSearchParams();
  const token = params.get("token")?.trim() ?? "";

  const [state, setState] = useState<State>({ kind: "loading" });
  const [decision, setDecision] = useState<DecisionState>({ kind: "idle" });
  const pendingRef = useRef(false);

  useEffect(() => {
    let active = true;
    if (!token) {
      setState({ kind: "missing" });
      return;
    }
    setState({ kind: "loading" });
    collaborationApi
      .resolveInvite(token)
      .then((invite) => {
        if (!active) return;
        const problem = inviteProblem(invite);
        setState(problem ? { kind: "invalid", message: problem } : { kind: "ready", invite });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const status = error instanceof ApiError ? error.problem.status : 0;
        setState({
          kind: "error",
          message:
            status === 404
              ? "这个邀请链接已失效或不存在。"
              : "暂时无法读取这条邀请，请稍后重试。",
        });
      });
    return () => {
      active = false;
    };
  }, [token]);

  const onAccept = useCallback(async () => {
    if (!token || pendingRef.current) return;
    pendingRef.current = true;
    setDecision({ kind: "pending" });
    try {
      const result = await collaborationApi.acceptInvite(token);
      setDecision({ kind: "accepted", result });
    } catch (error) {
      const status = error instanceof ApiError ? error.problem.status : 0;
      if (status === 401) {
        setDecision({ kind: "failed", message: "请先登录，再确认这条邀请。" });
      } else if (status === 409) {
        setDecision({ kind: "failed", message: "这是一条你自己发出的邀请。" });
      } else if (status === 404) {
        setDecision({ kind: "failed", message: "这个邀请链接已失效或不存在。" });
      } else {
        setDecision({
          kind: "failed",
          message: error instanceof ApiError ? error.problem.detail || "接受失败" : "接受失败",
        });
      }
    } finally {
      pendingRef.current = false;
    }
  }, [token]);

  const onDecline = useCallback(async () => {
    if (!token || pendingRef.current) return;
    pendingRef.current = true;
    setDecision({ kind: "pending" });
    try {
      await collaborationApi.declineInvite(token);
      setDecision({ kind: "declined" });
    } catch {
      setDecision({ kind: "declined" });
    } finally {
      pendingRef.current = false;
    }
  }, [token]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "missing") {
    return <PageState kind="empty" title="缺少邀请参数" description="请通过完整的协作邀请链接打开此页面。" />;
  }
  if (state.kind === "invalid" || state.kind === "error") {
    return <PageState kind="error" title="邀请不可用" description={state.message} />;
  }

  const { invite } = state;
  const inviterName = inviterDisplayName(invite);

  return (
    <div className="mx-auto max-w-lg py-6">
      <section className="flex flex-col gap-5 rounded-card border border-border/70 bg-card p-6">
        <div className="border-b border-border/60 pb-4">
          <h1 className="text-h2 font-semibold text-primary">协作邀请</h1>
          <p className="mt-1 text-meta text-muted-foreground">
            {inviterName} 邀请你一起协作编辑以下作品
          </p>
        </div>

        <dl className="flex flex-col gap-3 text-meta">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">协作对象</dt>
            <dd className="flex items-center gap-2 font-medium text-primary">
              <span className="rounded-pill border border-border bg-muted/60 px-2 py-0.5 text-caption text-muted-foreground">
                {targetTypeLabel(invite.targetType)}
              </span>
              <span>{invite.targetTitle || "全空间草稿"}</span>
            </dd>
          </div>

          {invite.note?.trim() ? (
            <div className="flex flex-col gap-1 rounded-control border border-border/60 bg-surface-sunken/50 p-3">
              <dt className="text-caption text-muted-foreground">备注 / 缘由</dt>
              <dd className="text-meta text-foreground">{invite.note}</dd>
            </div>
          ) : null}

          {formatExpiry(invite.expiresAt) ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">有效期至</dt>
              <dd className="tabular-nums text-foreground">{formatExpiry(invite.expiresAt)}</dd>
            </div>
          ) : null}
        </dl>

        {decision.kind === "failed" ? (
          <p role="alert" className="rounded-control border border-destructive/40 bg-card p-3 text-meta text-destructive">
            {decision.message}
          </p>
        ) : null}

        {decision.kind === "accepted" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
            <span className="text-meta font-medium text-primary">已同意协作</span>
            <Link
              to={targetEditHref(decision.result.targetType ?? invite.targetType, decision.result.targetId ?? invite.targetId)}
              className={cn(buttonVariants({ size: "sm" }))}
            >
              前往编辑
            </Link>
          </div>
        ) : decision.kind === "declined" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
            <span className="text-meta text-muted-foreground">已拒绝该协作邀请</span>
            <Link to="/" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              返回首页
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2 border-t border-border/60 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={decision.kind === "pending"}
              onClick={() => void onDecline()}
            >
              拒绝
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={decision.kind === "pending"}
              onClick={() => void onAccept()}
            >
              {decision.kind === "pending" ? "处理中…" : "同意协作"}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
