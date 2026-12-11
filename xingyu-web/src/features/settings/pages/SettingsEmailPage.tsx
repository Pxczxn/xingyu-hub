import { useEffect, useState } from "react";
import { BadgeCheck, KeyRound, MailWarning, ShieldAlert } from "lucide-react";
import { accountApi } from "@/api/account/account.api";
import { authApi } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { ArchetypeFrame } from "@/components/layout";
import { PageSection } from "@/components/shared/PageSection";
import { Button } from "@/components/ui/button";
import { PageState } from "@/components/shared/PageState";
import { cn } from "@/lib/cn";
import { checkNewEmail, emailChangeNotice } from "@/features/settings/account-security";
import { ReauthenticateDialog } from "@/features/settings/ReauthenticateDialog";
import { getStoredRecentAuth } from "@/features/settings/recent-auth";

/*
 * /settings/security/email (Phase 3H).
 *
 * TWO JOBS, TWO SECTIONS:
 *   1. 当前邮箱 — 看地址、看验证状态；未验证时发 REGISTER 验证邮件。
 *   2. 更换邮箱 — recent-auth + 向新地址发确认链接。提交不会立刻改绑。
 *
 * Contract (re-verified 2026-10-08 against CommunityMeController +
 * CommunityAccountService):
 *   POST /api/v1/me/email/change  { newEmail, password }  + X-Recent-Auth
 *     -> { currentEmail, pendingEmail, mailPending }
 *
 * TWO THINGS THIS PAGE MUST NOT GET WRONG:
 *
 *  1. **Submitting does not change the email here.** The backend mails a
 *     confirmation link to the NEW address; only following that link activates
 *     it. So the success copy says "已发送确认邮件", never "邮箱已修改".
 *  2. **`mailPending: false` is a failure.** It means the mail could not be
 *     delivered, so the change will never complete. The notice is rendered as a
 *     warning and the current email is named as still valid.
 *
 * Confirming a change revokes every session and the old address stops working
 * for login. That copy lives only in the change section.
 *
 * 2026-11-27: 验证当前邮箱与更换邮箱原先叠在一张表 + 一条侧轨里，未验证时
 * 「发送验证邮件」和「用密码确认身份」并排出现。现改为两个兄弟 PageSection，
 * SK3 不传 rail（与 SettingsDataExportPage 同形）。表单始终挂载。
 */

type Me = { email: string; emailVerified: boolean };

export function SettingsEmailPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [meState, setMeState] = useState<"loading" | "error" | "ready">("loading");

  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; message: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [hasGrant, setHasGrant] = useState(() => getStoredRecentAuth() !== null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: "success" | "warning";
    message: string;
  } | null>(null);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run `active` guard. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setMeState("loading");
    authApi
      .getMe()
      .then((data) => {
        if (!active) return;
        setMe({ email: data.email, emailVerified: data.emailVerified });
        setMeState("ready");
      })
      .catch(() => {
        if (active) setMeState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    setNotice(null);

    const grant = getStoredRecentAuth();
    if (!grant) {
      setHasGrant(false);
      setSubmitError("身份验证已过期，请先重新验证身份。");
      return;
    }
    setHasGrant(true);

    const check = checkNewEmail(newEmail, me?.email ?? null);
    if (!check.ok) {
      setFieldError(check.message);
      return;
    }
    if (!password) {
      setFieldError("请输入当前密码。");
      return;
    }
    setFieldError(null);

    setBusy(true);
    try {
      const result = await accountApi.changeEmail(
        { newEmail: newEmail.trim(), password },
        grant.id,
      );
      // NOT "邮箱已修改" — the change is pending confirmation.
      setNotice(emailChangeNotice(result));
      setNewEmail("");
      setPassword("");
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.problem.detail : "更换失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function onResendVerification() {
    if (!me?.email || resendBusy) return;
    setResendNotice(null);
    setResendBusy(true);
    try {
      const result = await authApi.resendEmailVerification(me.email);
      setResendNotice(
        result.mailPending
          ? { tone: "warning", message: "验证邮件发送失败，请稍后再试。" }
          : { tone: "success", message: "如该邮箱需要验证，我们已发出验证邮件，请查收。" },
      );
    } catch {
      setResendNotice({ tone: "warning", message: "发送失败，请稍后重试。" });
    } finally {
      setResendBusy(false);
    }
  }

  if (meState === "loading") {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="dense">
        <PageState kind="loading" />
      </ArchetypeFrame>
    );
  }
  if (meState === "error") {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="dense">
        <PageState kind="error" title="无法读取账号信息" description="请确认登录状态后重试。" />
        <div>
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </ArchetypeFrame>
    );
  }

  const unverified = Boolean(me && !me.emailVerified);

  return (
    <ArchetypeFrame skeleton="SK3" header="shell" density="compact">
      <PageSection
        id="email-heading"
        title="当前邮箱"
        description="用于登录、找回密码与接收通知。未验证时无法用这个地址完成找回。"
        contentClassName="flex flex-col gap-4"
      >
        <div data-testid="email-current-section" className="flex flex-col gap-4">
          {/*
            两行 key-value 用无表头的定义行，而非带「项目/当前值」表头的表格——
            表头给可跨行比较的列数据用，这里只是账户状态，表头是多余的视觉重量。
            待验证是正常初始状态，用 warning 色而非 destructive 红（红色留给真正的错误）。
          */}
          <div className="flex max-w-lg flex-col divide-y divide-border/60 rounded-card border border-border/70 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4">
              <span className="text-meta text-muted-foreground">邮箱</span>
              <span data-testid="email-current" className="break-all font-medium text-primary">
                {me?.email ?? "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <span className="text-meta text-muted-foreground">验证状态</span>
              {me && me.emailVerified ? (
                <span className="inline-flex items-center gap-1.5 text-meta text-success">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-success" />
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                  已验证
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-meta text-amber-600">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-amber-500" />
                  <MailWarning className="h-3.5 w-3.5" aria-hidden />
                  待验证
                </span>
              )}
            </div>
          </div>

          {unverified ? (
            /*
             * 未验证引导：与「更换邮箱」的 reauth 引导卡同构——图标 + 标题 +
             * 说明 + 主按钮。两块设置用同一套视觉语言，读者不必重新学一遍版式。
             */
            <div
              className="flex flex-col items-start gap-4 rounded-card border border-border/70 bg-card p-6 sm:flex-row sm:items-center sm:gap-6"
              data-testid="email-need-verify"
            >
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-pill bg-surface-sunken text-foreground-soft"
                aria-hidden
              >
                <MailWarning className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-meta leading-6 text-muted-foreground">
                  发送验证邮件后，打开邮件里的链接即可完成验证。这不会更换登录邮箱；未验证前无法用这个地址找回密码。
                </p>
              </div>
              <Button
                type="button"
                disabled={resendBusy}
                onClick={() => void onResendVerification()}
                data-testid="email-resend"
                className="w-full shrink-0 sm:w-auto"
              >
                {resendBusy ? "发送中…" : "验证邮箱"}
              </Button>
              {resendNotice ? (
                <p
                  role={resendNotice.tone === "warning" ? "alert" : "status"}
                  data-testid={`email-resend-notice-${resendNotice.tone}`}
                  className={cn(
                    "w-full text-meta leading-6",
                    resendNotice.tone === "warning" ? "text-destructive" : "text-foreground-soft",
                  )}
                >
                  {resendNotice.message}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </PageSection>

      <section aria-label="更换邮箱" data-testid="email-change-section" className="flex flex-col">
        {!hasGrant ? (
          /*
           * 未授权态：只显示引导，不渲染表单。
           * 旧实现把「请确认身份」和可填表单同时铺在一张卡里，读者会先填完两个字段
           * 才在提交时撞上「身份验证已过期」——门禁生效太晚，排版也像两件事叠在一起。
           * 现在这里是唯一的一件事：一个居中的引导卡 + 一个明确的主按钮。
           * onSubmit 里的 grant 检查仍保留，作为绕过 UI 时的纵深防御。
           */
          <div
            className="flex flex-col items-start gap-4 rounded-card border border-border/70 bg-card p-6 sm:flex-row sm:items-center sm:gap-6"
            data-testid="email-need-reauth"
          >
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-pill bg-surface-sunken text-foreground-soft"
              aria-hidden
            >
              <KeyRound className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-meta leading-6 text-muted-foreground">
                更换登录邮箱是敏感操作。确认后 15 分钟内可以提交更换，过期需要重新确认。
              </p>
            </div>
            <Button
              type="button"
              className="w-full shrink-0 sm:w-auto"
              onClick={() => setReauthOpen(true)}
            >
              更换邮箱
            </Button>
          </div>
        ) : (
          /* 授权态：身份状态 + 表单 + 独立的后果提示，限宽避免长输入框。 */
          <div
            className="flex max-w-lg flex-col gap-4 rounded-card border border-border/70 bg-card p-5 sm:p-6"
          >
            <p
              role="status"
              className="flex items-center gap-2 text-meta text-accent-strong"
            >
              <BadgeCheck className="h-4 w-4" aria-hidden />
              身份已确认，15 分钟内有效。
            </p>

            {submitError ? (
              <p
                role="alert"
                data-testid="email-error"
                className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-2.5 text-meta text-destructive"
              >
                {submitError}
              </p>
            ) : null}

            {notice ? (
              <p
                role={notice.tone === "warning" ? "alert" : "status"}
                data-testid={`email-notice-${notice.tone}`}
                className={cn(
                  "rounded-lg border px-4 py-2.5 text-meta",
                  notice.tone === "warning"
                    ? "border-destructive/25 bg-destructive/5 text-destructive"
                    : "border-border/70 bg-surface-sunken text-foreground-soft",
                )}
              >
                {notice.message}
              </p>
            ) : null}

            <form
              id="email-change-form"
              onSubmit={onSubmit}
              className="flex flex-col gap-4"
              data-testid="email-form"
            >
              <label className="flex flex-col gap-1.5 text-meta text-foreground-soft">
                新邮箱
                <input
                  type="email"
                  value={newEmail}
                  autoComplete="email"
                  aria-invalid={fieldError ? true : undefined}
                  onChange={(event) => {
                    setNewEmail(event.target.value);
                    setFieldError(null);
                  }}
                  className="focus-ring h-9 rounded-control border border-input bg-card px-3 text-sm text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-meta text-foreground-soft">
                当前密码
                <input
                  type="password"
                  value={password}
                  autoComplete="current-password"
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setFieldError(null);
                  }}
                  className="focus-ring h-9 rounded-control border border-input bg-card px-3 text-sm text-foreground"
                />
              </label>
              {fieldError ? (
                <p role="alert" className="text-meta text-destructive">
                  {fieldError}
                </p>
              ) : null}

              {/* 后果提示独立成警示条，与提交按钮分层，避免三条信息挤在一起。 */}
              <p
                className="flex items-start gap-2 rounded-control border border-amber-500/30 bg-amber-500/5 px-3 py-2.5 text-meta leading-6 text-foreground-soft"
                data-testid="email-change-consequences"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                确认后，所有设备会被退出登录，原邮箱将立即不能用于登录。
              </p>

              <div>
                <Button type="submit" disabled={busy} data-testid="email-submit">
                  {busy ? "提交中…" : "提交更换"}
                </Button>
              </div>
            </form>
          </div>
        )}
      </section>
      <ReauthenticateDialog
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        onVerified={() => setHasGrant(true)}
      />
    </ArchetypeFrame>
  );
}
