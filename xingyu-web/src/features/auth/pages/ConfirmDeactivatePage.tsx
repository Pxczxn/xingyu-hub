import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, ShieldAlert, ShieldOff } from "lucide-react";
import { authApi } from "@/api/auth/auth.api";
import { ArchetypeFrame } from "@/components/layout";
import { AuthStatusPanel, authStatusLinkClass, authStatusPrimaryClass } from "@/features/auth/components/AuthStatusPanel";
import { clearStoredRecentAuth } from "@/features/settings/recent-auth";
import { setStoredToken } from "@/lib/storage";

/*
 * /confirm-deactivate —— 管理员账号停用的邮件确认。
 * POST /api/v1/auth/account/deactivate/confirm { token } → { status: "DEACTIVATED" }
 */
export function ConfirmDeactivatePage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"confirming" | "deactivated" | "error">(
    token ? "confirming" : "error",
  );
  const inflight = useRef<ReturnType<typeof authApi.confirmAccountDeactivation> | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    let request = inflight.current;
    if (!request) {
      request = authApi.confirmAccountDeactivation(token).finally(() => {
        inflight.current = null;
      });
      inflight.current = request;
    }
    request
      .then((result) => {
        if (!active) return;
        if (result.status === "DEACTIVATED") {
          setStoredToken(null);
          clearStoredRecentAuth();
          setStatus("deactivated");
          return;
        }
        setStatus("error");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (status === "confirming") {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
        <AuthStatusPanel
          variant="banner"
          live
          icon={<Loader2 className="h-5 w-5 animate-spin" />}
          disc="bg-surface-sunken text-muted-foreground"
          title="正在确认停用"
          body="正在完成管理员账号停用，请稍候…"
        />
      </ArchetypeFrame>
    );
  }

  if (status === "deactivated") {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
        <AuthStatusPanel
          variant="banner"
          icon={<ShieldOff className="h-5 w-5" />}
          disc="bg-destructive/10 text-destructive"
          title="账号已停用"
          body="管理员账号已停用，将无法继续登录。当前版本没有提供自助恢复入口。"
          action={
            <Link to="/login" className={authStatusPrimaryClass}>
              返回登录
            </Link>
          }
        />
      </ArchetypeFrame>
    );
  }

  return (
    <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
      <AuthStatusPanel
        variant="banner"
        icon={<ShieldAlert className="h-5 w-5" />}
        disc="bg-destructive/10 text-destructive"
        title="确认未能完成"
        body="这个链接无效或已过期。若账号尚未停用，请回到设置页重新申请。"
        action={
          <Link to="/settings/data/delete-account" className={authStatusLinkClass}>
            返回停用账号
          </Link>
        }
      />
    </ArchetypeFrame>
  );
}
