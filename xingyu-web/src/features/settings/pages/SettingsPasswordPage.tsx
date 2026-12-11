import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { ApiError } from "@/api/client";
import { authApi } from "@/api/auth/auth.api";
import type { PasswordPolicy } from "@/api/auth/auth.types";
import { ArchetypeFrame } from "@/components/layout";
import { PageMasthead } from "@/components/shared/PageMasthead";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  PASSWORD_POLICY_FALLBACK_NOTICE,
  passwordRulesHint,
  usingFallbackPasswordPolicy,
  validatePasswordClient,
} from "@/lib/password-rules";
import { getPublicConfig } from "@/lib/public-config";

export function SettingsPasswordPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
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
    setConfirmError(null);
    setSaved(false);

    if (!currentPassword) {
      setError("请输入当前密码");
      return;
    }
    if (newPassword !== confirmPassword) {
      setConfirmError("两次输入的新密码不一致");
      return;
    }
    const ruleError = validatePasswordClient(newPassword, passwordRules);
    if (ruleError) {
      setError(ruleError);
      return;
    }

    setSubmitting(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.problem.detail || err.problem.title
          : "修改密码失败，请稍后重试。",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ArchetypeFrame
      skeleton="SK5"
      header="line"
      density="compact"
      headerSlot={
        <PageMasthead
          title="修改密码"
          description="定期更换密码可提升账号安全性。修改成功后，其他设备上的登录会话将自动退出。"
        />
      }
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-w-lg flex-col gap-4 rounded-card border border-border/70 bg-card p-5"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="current-password">当前密码</Label>
            <Link to="/forgot-password" className="text-caption text-accent-strong hover:underline">
              忘记当前密码？去邮箱重置
            </Link>
          </div>
          <PasswordInput
            id="current-password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setSaved(false);
            }}
            required
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="new-password">新密码</Label>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setSaved(false);
            }}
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
          <Label htmlFor="confirm-password">确认新密码</Label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setConfirmError(null);
              setSaved(false);
            }}
            aria-invalid={confirmError ? true : undefined}
            aria-describedby={confirmError ? "settings-password-confirm-error" : undefined}
            required
          />
          {confirmError ? (
            <p id="settings-password-confirm-error" role="alert" className="text-meta text-destructive">
              {confirmError}
            </p>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="text-meta text-destructive">
            {error}
          </p>
        ) : null}

        {saved ? (
          <p
            role="status"
            className="flex items-center gap-2 rounded-control border border-border bg-surface-sunken px-3 py-2 text-meta text-foreground-soft"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-strong" aria-hidden />
            密码已更新，其他设备会话已自动退出。
          </p>
        ) : null}

        <div>
          <Button type="submit" disabled={submitting}>
            {submitting ? "保存中…" : "保存新密码"}
          </Button>
        </div>
      </form>
    </ArchetypeFrame>
  );
}
