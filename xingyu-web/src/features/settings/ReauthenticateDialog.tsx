import { useRef, useState } from "react";
import { accountApi } from "@/api/account/account.api";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { checkPasswordForReauth } from "@/features/settings/account-security";
import { setStoredRecentAuth } from "@/features/settings/recent-auth";

type ReauthenticateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVerified: () => void;
};

export function ReauthenticateDialog({
  open,
  onOpenChange,
  onVerified,
}: ReauthenticateDialogProps) {
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  function dismiss() {
    if (busy) return;
    setPassword("");
    setFieldError(null);
    setSubmitError(null);
    onOpenChange(false);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    const check = checkPasswordForReauth(password);
    if (!check.ok) {
      setFieldError(check.message);
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      const grant = await accountApi.reAuthenticate(password);
      const expiresAt = grant.expiresAt ?? new Date(Date.now() + 15 * 60_000).toISOString();
      setStoredRecentAuth(grant.recentAuthId, expiresAt);
      setPassword("");
      onVerified();
      onOpenChange(false);
    } catch (error) {
      setSubmitError(
        error instanceof ApiError ? error.problem.detail : "身份验证失败，请稍后重试。",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent
        role="alertdialog"
        hideClose
        data-testid="reauth-dialog"
        className="max-w-md rounded-xl bg-card"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          passwordRef.current?.focus();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogTitle>身份再验证</DialogTitle>
        <DialogDescription className="text-sm leading-6 text-muted-foreground">
          为保护账号，需要先用当前密码验证身份。验证结果 15 分钟内有效。
        </DialogDescription>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="reauth-form">
          {submitError ? (
            <p
              role="alert"
              data-testid="reauth-error"
              className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-meta text-destructive"
            >
              {submitError}
            </p>
          ) : null}
          <label className="flex flex-col gap-1.5 text-meta text-foreground-soft">
            当前密码
            <input
              ref={passwordRef}
              type="password"
              value={password}
              autoComplete="current-password"
              aria-invalid={fieldError ? true : undefined}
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
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              data-testid="reauth-cancel"
              onClick={dismiss}
            >
              取消
            </Button>
            <Button type="submit" disabled={busy} data-testid="reauth-submit">
              {busy ? "验证中…" : "验证"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
