import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, MailCheck } from "lucide-react";
import { ApiError } from "@/api/client";
import { authApi } from "@/api/auth/auth.api";
import type { PasswordPolicy } from "@/api/auth/auth.types";
import { ArchetypeFrame } from "@/components/layout";
import { AuthActionBar } from "@/features/auth/components/AuthActionBar";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFormError } from "@/features/auth/components/AuthFormError";
import {
  AuthStatusPanel,
  authStatusLinkClass,
  authStatusPrimaryClass,
} from "@/features/auth/components/AuthStatusPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  PASSWORD_POLICY_FALLBACK_NOTICE,
  passwordRulesHint,
  usingFallbackPasswordPolicy,
  validatePasswordClient,
} from "@/lib/password-rules";
import { getPublicConfig } from "@/lib/public-config";

/**
 * Forgot password (Phase 1A, extended with 6-digit email code + link dual mode).
 * Real contract:
 * - POST /api/v1/auth/password-recovery { login }
 * - POST /api/v1/auth/password-reset { login, code, password } | { token, password }
 */
export function ForgotPasswordPage() {
  const [login, setLogin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [passwordRules, setPasswordRules] = useState<PasswordPolicy | undefined>();
  const [passwordPolicyFallback, setPasswordPolicyFallback] = useState(false);

  useEffect(() => {
    getPublicConfig()
      .then((config) => {
        setPasswordRules(config.password);
        setPasswordPolicyFallback(usingFallbackPasswordPolicy(config.password));
      })
      .catch(() => setPasswordPolicyFallback(true));
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const result = await authApi.requestPasswordRecovery(login);
      setSent(true);
      if (result.mailPending) {
        const devParts = ["邮件通道暂未配置，请联系管理员或使用以下调试信息："];
        if (result.devResetCode) devParts.push(`验证码：${result.devResetCode}`);
        if (result.devResetLink) devParts.push(`重置链接：${result.devResetLink}`);
        setNotice(devParts.join(" "));
      } else if (result.devResetCode || result.devResetLink) {
        const devParts = [];
        if (result.devResetCode) devParts.push(`开发环境验证码：${result.devResetCode}`);
        if (result.devResetLink) devParts.push(`开发环境重置链接：${result.devResetLink}`);
        setNotice(devParts.join(" · "));
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.problem.detail || err.problem.title
          : "请求失败，请稍后重试。",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCodeReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResetError(null);
    setConfirmError(null);

    if (!code.trim()) {
      setResetError("请输入邮箱收到的 6 位验证码");
      return;
    }
    if (password !== confirm) {
      setConfirmError("两次输入的密码不一致");
      return;
    }
    const ruleError = validatePasswordClient(password, passwordRules);
    if (ruleError) {
      setResetError(ruleError);
      return;
    }

    setResetting(true);
    try {
      await authApi.resetPasswordWithCode({ login, code: code.trim(), password });
      setResetDone(true);
    } catch (err) {
      setResetError(
        err instanceof ApiError
          ? err.problem.detail || err.problem.title
          : "重置失败，请检查验证码后重试。",
      );
    } finally {
      setResetting(false);
    }
  }

  if (resetDone) {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="compact">
        <AuthStatusPanel
          variant="line"
          icon={<CheckCircle2 className="h-5 w-5" />}
          disc="bg-accent-soft text-accent-strong"
          title="密码已重置"
          body="新密码已生效，请使用新密码重新登录。"
          action={
            <Link to="/login" className={authStatusPrimaryClass}>
              前往登录
            </Link>
          }
        />
      </ArchetypeFrame>
    );
  }

  if (sent) {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="compact">
        <AuthCard
          variant="line"
          title="重置链接与验证码已发送"
          description="如该账号存在，我们已向绑定邮箱发送 6 位验证码和重置链接，任选一种方式即可完成重置。"
          contentClassName="gap-4"
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setPassword("");
                  setConfirm("");
                  setResetError(null);
                  setConfirmError(null);
                }}
                className={authStatusLinkClass}
              >
                换一个账号再试
              </button>
              <Link to="/login" className="text-accent-strong hover:underline">
                返回登录
              </Link>
            </div>
          }
        >
          <div className="flex items-start gap-2.5 rounded-card border border-border/70 bg-surface-sunken px-3.5 py-3 text-meta text-foreground-soft">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" aria-hidden />
            <div className="min-w-0 space-y-1">
              <p>你可以直接点击邮件里的重置链接，或在下方输入 6 位验证码立即设置新密码。</p>
              {notice ? <p className="break-all text-caption text-muted-foreground">{notice}</p> : null}
            </div>
          </div>

          <form onSubmit={handleCodeReset} className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="reset-code">6 位邮箱验证码</Label>
              <Input
                id="reset-code"
                inputMode="numeric"
                maxLength={6}
                placeholder="输入 6 位数字验证码"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="bg-surface-sunken tracking-widest"
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="reset-new-password">新密码</Label>
              <PasswordInput
                id="reset-new-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <p className="text-caption text-muted-foreground">{passwordRulesHint(passwordRules)}</p>
              {passwordPolicyFallback ? (
                <p role="status" className="text-caption text-warning">
                  {PASSWORD_POLICY_FALLBACK_NOTICE}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="reset-confirm-password">确认新密码</Label>
              <PasswordInput
                id="reset-confirm-password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setConfirmError(null);
                }}
                aria-invalid={confirmError ? true : undefined}
                aria-describedby={confirmError ? "reset-confirm-error" : undefined}
                required
              />
              {confirmError ? (
                <p id="reset-confirm-error" role="alert" className="text-meta text-destructive">
                  {confirmError}
                </p>
              ) : null}
            </div>

            {resetError ? (
              <AuthFormError id="forgot-reset-error" testId="forgot-reset-error" focusOnMount>
                {resetError}
              </AuthFormError>
            ) : null}

            <AuthActionBar placement="inline">
              <Button type="submit" className="w-full" disabled={resetting}>
                {resetting ? "重置中…" : "使用验证码重置密码"}
              </Button>
            </AuthActionBar>
          </form>
        </AuthCard>
      </ArchetypeFrame>
    );
  }

  return (
    <ArchetypeFrame skeleton="SK5" header="shell" density="compact">
      <AuthCard
        variant="line"
        title="找回密码"
        description="输入注册时使用的邮箱或用户名，我们会发送重置链接与 6 位验证码。"
        contentClassName="gap-3"
        footer={
          <Link to="/login" className="text-accent-strong hover:underline">
            返回登录
          </Link>
        }
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="login">邮箱或用户名</Label>
            <Input
              id="login"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              autoComplete="username"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "forgot-error" : undefined}
              className="bg-surface-sunken"
              required
            />
          </div>

          {error ? (
            <AuthFormError id="forgot-error" testId="forgot-password-error" focusOnMount>
              {error}
            </AuthFormError>
          ) : null}

          <AuthActionBar placement="inline">
            <Button type="submit" className="w-full" disabled={submitting || !login}>
              {submitting ? "发送中…" : "发送重置邮件"}
            </Button>
          </AuthActionBar>
        </form>
      </AuthCard>
    </ArchetypeFrame>
  );
}
