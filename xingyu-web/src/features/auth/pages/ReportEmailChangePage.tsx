import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { authApi } from "@/api/auth/auth.api";
import { ArchetypeFrame } from "@/components/layout";
import { AuthStatusPanel, authStatusLinkClass, authStatusPrimaryClass } from "@/features/auth/components/AuthStatusPanel";
import { clearStoredRecentAuth } from "@/features/settings/recent-auth";
import { setStoredToken } from "@/lib/storage";

/*
 * /report-email-change —— 报告「非本人发起的邮箱换绑」（2026-11-28）。
 *
 * 这个页面来自发往旧邮箱的安全告警邮件里的链接。后端契约：
 *   POST /api/v1/auth/email/change/report { token }
 *     -> { status: "FROZEN" }（冻结 pending 换绑 + 撤销全部会话）
 *
 * 关键语义（必须在文案里说清，不能含糊成「已撤销更换」）：
 *   - 「冻结」= 待确认的那次换绑申请作废，新邮箱确认链接从此失效；
 *   - 邮箱**从头到尾没变过**，所以不存在「改回」这个动作；
 *   - 全部会话被撤销（攻击者的被盗会话当场失效），因此本地 token 与 reauth
 *     grant 都要清掉，否则下一次请求会拿到 401、让用户以为页面坏了。
 *
 * 告警链接只授予「冻结」能力，不授予账号控制权——这是与「一键改回的撤销链接」
 * 的根本区别，后者本身会变成新的控制权争夺点。所以本页在冻结之后引导用户
 * **改密码**（消除攻击者已知密码这个根因），而不是提供任何「恢复邮箱」操作。
 *
 * 单飞守卫：与 VerifyEmailPage 同构。StrictMode（dev）下 effect 跑两遍，而报告
 * 端点用 consumeOnce 原子消费 token，第二遍必得 EMAIL_TOKEN_INVALID——若不共享
 * 在途请求，第二遍的错误会把第一遍的成功覆盖成「报告失败」。
 */
export function ReportEmailChangePage() {
  const [params] = useSearchParams();
  const token = params.get("token");

  const [status, setStatus] = useState<"reporting" | "frozen" | "error">(
    token ? "reporting" : "error",
  );
  const inflight = useRef<ReturnType<typeof authApi.reportEmailChange> | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    let request = inflight.current;
    if (!request) {
      request = authApi.reportEmailChange(token).finally(() => {
        inflight.current = null;
      });
      inflight.current = request;
    }
    request
      .then((result) => {
        if (!active) return;
        if (result.status === "FROZEN") {
          // 会话已被后端撤销：本地凭证立即作废，reauth grant 同步清除。
          setStoredToken(null);
          clearStoredRecentAuth();
          setStatus("frozen");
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

  if (status === "reporting") {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
        <AuthStatusPanel
          variant="banner"
          live
          icon={<Loader2 className="h-5 w-5 animate-spin" />}
          disc="bg-surface-sunken text-muted-foreground"
          title="正在处理你的报告"
          body="正在冻结本次邮箱换绑申请，请稍候…"
        />
      </ArchetypeFrame>
    );
  }

  if (status === "frozen") {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
        <AuthStatusPanel
          variant="banner"
          icon={<ShieldCheck className="h-5 w-5" />}
          disc="bg-accent-soft text-accent-strong"
          title="已冻结本次邮箱换绑"
          body={
            <>
              这次换绑申请已作废，发往新邮箱的确认链接不再有效。
              <br />
              你的登录邮箱没有变化，仍是你一直使用的那个地址。为保护账号，我们已退出所有设备的登录状态，请用原邮箱重新登录。
              <br />
              <strong className="font-medium text-foreground">
                如果这次申请确实不是你本人操作，请尽快登录并修改密码。
              </strong>
            </>
          }
          action={
            <>
              <Link to="/forgot-password" className={authStatusPrimaryClass}>
                修改密码
              </Link>
              <Link to="/login" className={authStatusLinkClass}>
                返回登录
              </Link>
            </>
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
        title="报告未能完成"
        body={
          <>
            这个链接无效或已过期（可能已被使用过）。你的邮箱目前没有因为本次报告而发生变化。
            <br />
            若你发现账号异常，请直接通过找回密码重获控制权，或联系管理员。
          </>
        }
        action={
          <Link to="/forgot-password" className={authStatusPrimaryClass}>
            找回密码
          </Link>
        }
      />
    </ArchetypeFrame>
  );
}
