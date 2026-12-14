import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Users } from "lucide-react";
import { ApiError } from "@/api/client";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxyLinkInvitePreview } from "@/api/galaxies/galaxies.types";
import { ArchetypeFrame } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { GalaxyVisual } from "@/components/visual/GalaxyVisual";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth.store";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/relative-time";

export function GalaxyInviteLandingPage() {
  const { token = "" } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { status: authStatus } = useAuth();
  const isAuthenticated = authStatus === "authenticated";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<GalaxyLinkInvitePreview | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError("邀请链接无效");
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    galaxiesApi
      .previewLinkInvite(token)
      .then((data) => {
        if (!active) return;
        setPreview(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.problem.detail || "邀请链接不存在或已失效"
            : "无法读取邀请信息，请稍后重试",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, isAuthenticated]);

  async function handleAccept() {
    if (!token || accepting) return;
    setAccepting(true);
    setAcceptError(null);
    try {
      const galaxy = await galaxiesApi.acceptLinkInvite(token);
      navigate(`/galaxies/${encodeURIComponent(galaxy.slug)}`, { replace: true });
    } catch (err: unknown) {
      setAcceptError(
        err instanceof ApiError
          ? err.problem.detail || "加入失败，请稍后重试"
          : "加入失败，请稍后重试",
      );
      setAccepting(false);
    }
  }

  if (loading) {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="compact">
        <PageState kind="loading" />
      </ArchetypeFrame>
    );
  }

  if (error || !preview) {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="compact">
        <div className="space-y-4">
          <PageState
            kind="empty"
            title="邀请链接无效"
            description={error ?? "该邀请链接不存在或已失效。"}
          />
          <p className="text-center">
            <Link to="/galaxies" className={cn(buttonVariants({ variant: "outline" }))}>
              探索其他星系
            </Link>
          </p>
        </div>
      </ArchetypeFrame>
    );
  }

  const expiresLabel = preview.expiresAt ? formatRelativeTime(preview.expiresAt) : null;

  return (
    <ArchetypeFrame skeleton="SK5" header="shell" density="compact">
      <div className="rounded-card border border-border/70 bg-card p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <GalaxyVisual
            stableKey={preview.galaxySlug}
            official={preview.official}
            variant="hero"
            className="h-28 w-full shrink-0 rounded-card sm:w-40"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-h1 text-primary">{preview.galaxyName}</h1>
              {preview.official ? (
                <span className="rounded-pill bg-primary px-2 py-0.5 text-caption font-medium text-primary-foreground">
                  官方
                </span>
              ) : null}
            </div>
            <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <Users className="h-3.5 w-3.5" aria-hidden />
              <span>{preview.memberCount} 位成员</span>
              <span>·</span>
              <span>由 {preview.inviterName} 邀请</span>
            </p>
            {preview.galaxyDescription ? (
              <p className="text-body text-foreground-soft">{preview.galaxyDescription}</p>
            ) : null}
            {preview.note ? (
              <p className="rounded-control border border-border/60 bg-surface-sunken px-3 py-2 text-meta text-foreground-soft">
                “{preview.note}”
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-6 border-t border-border/70 pt-5">
          {preview.alreadyMember ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-meta text-foreground-soft">
                <CheckCircle2 className="h-4 w-4 text-accent-strong" aria-hidden />
                你已是该星系成员
              </p>
              <Link
                to={`/galaxies/${encodeURIComponent(preview.galaxySlug)}`}
                className={cn(buttonVariants({ variant: "default" }))}
              >
                进入星系
              </Link>
            </div>
          ) : !preview.usable ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-meta text-muted-foreground">
                {preview.status === "EXPIRED"
                  ? "该邀请链接已过期"
                  : preview.status === "REVOKED"
                    ? "该邀请链接已被撤销"
                    : "该邀请链接已达使用次数上限"}
              </p>
              <Link to="/galaxies" className={cn(buttonVariants({ variant: "outline" }))}>
                探索其他星系
              </Link>
            </div>
          ) : !isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-meta text-muted-foreground">
                剩余可用 {Math.max(0, preview.maxUses - preview.usedCount)} 次
                {expiresLabel ? ` · 有效期 ${expiresLabel}` : ""}
              </p>
              <Link
                to={`/login?returnTo=${encodeURIComponent(`/galaxy-invites/${token}`)}`}
                className={cn(buttonVariants({ variant: "default" }))}
              >
                登录后加入星系
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {acceptError ? (
                <p role="alert" className="text-meta text-destructive">
                  {acceptError}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-meta text-muted-foreground">
                  接受邀请后将直接加入该星系
                  {expiresLabel ? ` · 有效期 ${expiresLabel}` : ""}
                </p>
                <Button type="button" disabled={accepting} onClick={() => void handleAccept()}>
                  {accepting ? "加入中…" : "接受邀请并加入"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ArchetypeFrame>
  );
}
