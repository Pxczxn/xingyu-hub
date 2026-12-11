import { useEffect, useState } from "react";
import { AlertTriangle, Check, MinusCircle, ShieldAlert } from "lucide-react";
import { accountApi } from "@/api/account/account.api";
import { authApi } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { ArchetypeFrame } from "@/components/layout";
import { PageSection } from "@/components/shared/PageSection";
import { Button } from "@/components/ui/button";
import { ReauthenticateDialog } from "@/features/settings/ReauthenticateDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ACCOUNT_DEACTIVATION_CONFIRM_LABEL,
  ACCOUNT_DEACTIVATION_WARNING,
} from "@/features/settings/account-security";
import { getStoredRecentAuth, clearStoredRecentAuth } from "@/features/settings/recent-auth";

/*
 * /settings/data/delete-account (Phase 3H).
 *
 * ⚠️ The honest description of this endpoint, which is why the page is careful:
 *
 *   `CommunityAccountService.requestAccountDeletion` does exactly ONE thing —
 *   `user.setStatus("SUSPENDED")` and `updateById`. There is:
 *     - no confirmation email,
 *     - no grace period,
 *     - no cancel endpoint,
 *     - no erasure or anonymisation of the user's content, anywhere.
 *
 *   So this is a **deactivation**, not a deletion, and it is effectively a
 *   one-way door from the UI. The page therefore:
 *     1. says 停用 (deactivate), never 永久删除,
 *     2. lists what actually happens (cannot log in; content is NOT removed),
 *     3. requires TYPING a confirmation phrase — a single click is too cheap for
 *        an irreversible action,
 *     4. tells the user there is no self-service way back.
 *
 * Rendering a "delete everything forever" button here would misrepresent the
 * backend and could cost someone their account on a misunderstanding.
 *
 * --- 2026-10-08 (Settings Contract Recovery, B2) ---------------------------
 * The endpoint now demands a FRESH, SINGLE-USE re-auth grant
 * (`X-Recent-Auth`). Before this round any logged-in session could POST the
 * deactivation with no proof of identity at all — one stolen/CSRF'd session was
 * enough to permanently deactivate someone's account.
 *
 * Two consequences this page has to handle honestly:
 *
 *  1. The user may arrive with no grant (or an expired one). Rather than
 *     failing at submit time with a bare 403, the page shows the
 *     "需要先验证身份" state up front and links to the re-auth page with a
 *     returnTo back here — same flow the email page already uses.
 *  2. The grant is **consumed** by the call, so it cannot be reused. After a
 *     failure the stored grant is cleared and `hasGrant` goes false, which is
 *     accurate: whatever the server said about the reason, that grant is gone.
 *
 * The three FACTS below were re-verified against the code this round, and item
 * 2 is new: deactivation also kills every device's session and every issued
 * API Token. It reads as "more thorough" to the user, but the real reason the
 * code checks is that it needs no second source of truth — account status is
 * authoritative on its own.
 *
 * --- 2026-10-03 structure pass ---------------------------------------------
 * The danger used to be typeset exactly like every harmless setting: a section
 * heading, one red line of text, a bullet list, a form. Nothing about the page
 * said "stop and read this" — the only signal was the colour of one paragraph.
 *
 * It is now a single CONTAINED DANGER PANEL: destructive border and wash, a
 * warning band with an icon at the top, the consequences as a divided list, and
 * the typed confirmation living INSIDE the same panel as the last step. The
 * panel is the only thing on the page, so there is no neighbouring control to
 * mistake for a safe alternative.
 *
 * This is the one settings page that should NOT look like the other eight. That
 * is the point.
 *
 * --- 2026-11-10 批次 C：SK3 · 壳 / 松 / 齐 -------------------------------
 * 壳：标题仍由 `SettingsLayout` 的 h1 提供，本页只出 `PageSection` 的 h2「停用账号」。
 * 松：整页只有一块（危险面板），所以"松"落在这一块内部 —— 卡内边距 24px、事实行
 *     `py-3.5` + `leading-6`、说明与确认分三段。危险页应当比其它设置页读得更慢，
 *     这正是它与「表」密度页（API Token / 邮箱）的差别。
 * 齐：无侧栏，所有块与主列同宽。
 * 请求、grant 生命周期、确认短语逻辑一行未动。
 * ---------------------------------------------------------------------------
 */

const CONFIRM_PHRASE = "停用账号";

function cooldownMessage(strike: number, until: string) {
  const when = new Date(until).toLocaleString("zh-CN");
  const window = strike === 4 ? "24 小时" : strike === 5 ? "一周" : "一个月";
  return `已取消本次停用。${window}内不能再次申请，冷却至 ${when}。`;
}

const FACTS = [
  "停用后 24 小时内仍可登录，可在本页取消停用。",
  "24 至 36 小时无法登录，可在登录页取消停用。超过 36 小时只能申请恢复。",
  "你已发布的内容不会被自动删除，也不会被匿名化。",
  "已创建的 API Token 会立即失效。管理员账号停用前还会向登录邮箱发送验证码。",
];

function StepMark({
  label,
  done = false,
  current = false,
}: {
  label: string;
  done?: boolean;
  current?: boolean;
}) {
  return (
    <span
      className={
        done
          ? "relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-accent-soft text-accent-strong"
          : current
            ? "relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-primary text-meta font-medium text-primary-foreground"
            : "relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-pill border border-border bg-background text-meta text-muted-foreground"
      }
      aria-hidden
    >
      {done ? <Check className="h-4 w-4" /> : label}
    </span>
  );
}

export function SettingsDeleteAccountPage() {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<{ mailPending: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [hasGrant, setHasGrant] = useState(() => getStoredRecentAuth() !== null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [restored, setRestored] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<string | null>(null);
  const [abandonStrike, setAbandonStrike] = useState(0);
  const [banned, setBanned] = useState(false);

  useEffect(() => {
    let active = true;
    authApi
      .getMe()
      .then((me) => {
        if (!active) return;
        if (me.deactivationPhase === "SETTINGS_CANCEL") {
          setRequested(true);
          return;
        }
        if (me.deactivationCodePending) {
          setPendingEmail({ mailPending: false });
        }
        if (me.deactivationCooldownUntil) {
          setCooldownUntil(me.deactivationCooldownUntil);
          setAbandonStrike(me.deactivationAbandonCount ?? 0);
        }
      })
      .catch(() => {
        /* 未登录或会话已过 24h：保持默认停用表单 */
      });
    return () => {
      active = false;
    };
  }, []);

  async function onConfirm() {
    const grant = getStoredRecentAuth();
    if (!grant) {
      setHasGrant(false);
      setConfirmOpen(false);
      setError("身份验证已过期，请先重新验证身份。");
      return;
    }
    setHasGrant(true);
    setBusy(true);
    setError(null);
    try {
      const result = await accountApi.requestAccountDeletion(grant.id);
      setConfirmOpen(false);
      if (result.pendingEmail) {
        setPendingEmail({ mailPending: Boolean(result.mailPending) });
        return;
      }
      clearStoredRecentAuth();
      setRequested(true);
    } catch (err) {
      // 服务端在停用成功时才会消费 grant，但失败原因不止一种（网络错误时 grant
      // 其实还可用）。所以这里**不能**假设 grant 已死，也不能留着它不管 ——
      // 保守做法是清掉并要求重新验证：代价是多输一次密码，代价的代价是
      // 一个可能已被消费掉的凭证被反复重放。宁可多一次验证，不可少一次防重放。
      clearStoredRecentAuth();
      setHasGrant(false);
      setConfirmOpen(false);
      setError(err instanceof ApiError ? err.problem.detail : "操作失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  if (pendingEmail) {
    const canSubmitCode = /^\d{6}$/.test(code.trim()) && !busy;
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
        <div
          className="rounded-card border border-border/70 bg-card p-8"
          data-testid="delete-account-pending-email"
        >
          <span
            className="mx-auto grid h-11 w-11 place-items-center rounded-pill bg-surface-sunken text-muted-foreground"
            aria-hidden
          >
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h2 className="mt-3 text-center text-h2 text-primary">输入邮箱验证码</h2>
          <p className="mx-auto mt-1.5 max-w-md text-center text-meta leading-6 text-muted-foreground">
            {pendingEmail.mailPending
              ? "验证码邮件没能发出。账号尚未停用，请稍后重发或联系管理员。"
              : "管理员账号停用前必须输入发到登录邮箱的 6 位验证码。账号目前仍然可用，未确认前不会停用。"}
          </p>
          <form
            className="mx-auto mt-5 flex max-w-sm flex-col gap-3"
            data-testid="delete-account-code-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSubmitCode) return;
              setBusy(true);
              setError(null);
              void accountApi
                .confirmDeactivationCode(code.trim())
                .then(() => {
                  setPendingEmail(null);
                  setRequested(true);
                })
                .catch((err) => {
                  setError(err instanceof ApiError ? err.problem.detail : "验证码无效，请重试。");
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          >
            <label className="flex flex-col gap-1.5 text-meta text-foreground-soft">
              验证码
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                className="focus-ring h-9 rounded-control border border-input bg-card px-3 text-center text-sm tracking-[0.4em] text-foreground"
                data-testid="delete-account-code-input"
              />
            </label>
            {error ? (
              <p role="alert" className="text-meta text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="destructive" disabled={!canSubmitCode}>
              {busy ? "处理中…" : "确认停用"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              data-testid="delete-account-code-cancel"
              onClick={() => {
                setBusy(true);
                setError(null);
                void accountApi
                  .abandonDeactivationCode()
                  .then((result) => {
                    setPendingEmail(null);
                    setCode("");
                    setAbandonStrike(result.strike);
                    setCooldownUntil(result.cooldownUntil);
                    setBanned(Boolean(result.banned));
                  })
                  .catch((err) => {
                    setError(err instanceof ApiError ? err.problem.detail : "取消失败，请稍后重试。");
                  })
                  .finally(() => {
                    setBusy(false);
                  });
              }}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              data-testid="delete-account-resend-code"
              onClick={() => {
                setBusy(true);
                setError(null);
                void accountApi
                  .resendDeactivationCode()
                  .then((result) => {
                    setPendingEmail({ mailPending: Boolean(result.mailPending) });
                  })
                  .catch((err) => {
                    setError(err instanceof ApiError ? err.problem.detail : "重发失败，请稍后重试。");
                  })
                  .finally(() => {
                    setBusy(false);
                  });
              }}
            >
              重新发送验证码
            </Button>
          </form>
        </div>
      </ArchetypeFrame>
    );
  }

  async function onCancelDeactivation() {
    setBusy(true);
    setError(null);
    try {
      await accountApi.cancelDeactivation();
      setRequested(false);
      setRestored(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.problem.detail : "取消停用失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  if (banned) {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
        <div
          className="rounded-card border border-border/70 bg-card p-8 text-center"
          data-testid="delete-account-banned"
        >
          <span
            className="mx-auto grid h-11 w-11 place-items-center rounded-pill bg-surface-sunken text-muted-foreground"
            aria-hidden
          >
            <MinusCircle className="h-5 w-5" />
          </span>
          <h2 className="mt-3 text-h2 text-primary">账号已封禁</h2>
          <p className="mx-auto mt-1.5 max-w-md text-meta leading-6 text-muted-foreground">
            因多次无效操作已被封禁，解禁需在登录页申请。
          </p>
        </div>
      </ArchetypeFrame>
    );
  }

  if (restored) {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
        <div
          className="rounded-card border border-border/70 bg-card p-8 text-center"
          data-testid="delete-account-restored"
        >
          <span
            className="mx-auto grid h-11 w-11 place-items-center rounded-pill bg-surface-sunken text-muted-foreground"
            aria-hidden
          >
            <Check className="h-5 w-5" />
          </span>
          <h2 className="mt-3 text-h2 text-primary">已取消停用</h2>
          <p className="mx-auto mt-1.5 max-w-md text-meta leading-6 text-muted-foreground">
            账号已恢复可用。
          </p>
        </div>
      </ArchetypeFrame>
    );
  }

  if (requested) {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
        <div
          className="rounded-card border border-border/70 bg-card p-8 text-center"
          data-testid="delete-account-done"
        >
          <span
            className="mx-auto grid h-11 w-11 place-items-center rounded-pill bg-surface-sunken text-muted-foreground"
            aria-hidden
          >
            <MinusCircle className="h-5 w-5" />
          </span>
          <h2 className="mt-3 text-h2 text-primary">账号已停用</h2>
          <p className="mx-auto mt-1.5 max-w-md text-meta leading-6 text-muted-foreground">
            24 小时内你仍可登录。现在取消停用即可立即恢复。
          </p>
          {error ? (
            <p role="alert" className="mt-4 text-meta text-destructive">
              {error}
            </p>
          ) : null}
          <Button
            type="button"
            className="mt-5"
            disabled={busy}
            data-testid="delete-account-cancel-deactivation"
            onClick={() => void onCancelDeactivation()}
          >
            {busy ? "处理中…" : "取消停用"}
          </Button>
        </div>
      </ArchetypeFrame>
    );
  }

  const coolingDown =
    Boolean(cooldownUntil) && Date.parse(cooldownUntil ?? "") > Date.now();
  const canConfirm = typed.trim() === CONFIRM_PHRASE && !busy && hasGrant && !coolingDown;

  return (
    <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
      <PageSection id="delete-heading" title="停用账号">
        <ol className="flex flex-col" data-testid="delete-account-flow">
          <li className="relative flex gap-4 pb-8">
            {hasGrant ? (
              <span
                className="absolute bottom-0 left-[15px] top-8 w-px bg-border"
                aria-hidden
              />
            ) : null}
            <StepMark done={hasGrant} current={!hasGrant} label="1" />
            <div className="min-w-0 flex-1 pt-0.5">
              <h3 className="text-card font-medium text-primary">验证身份</h3>
              {hasGrant ? (
                <p className="mt-1 text-meta leading-6 text-muted-foreground">
                  已用当前密码确认，15 分钟内有效。
                </p>
              ) : (
                <div
                  className="mt-3 flex flex-col gap-3 rounded-card border border-border/70 bg-surface-sunken/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                  data-testid="delete-account-need-reauth"
                >
                  <p className="flex items-center gap-2 text-meta text-foreground">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    停用账号前需要先用当前密码验证身份。
                  </p>
                  <Button
                    type="button"
                    className="w-fit shrink-0"
                    onClick={() => setReauthOpen(true)}
                  >
                    去验证身份
                  </Button>
                </div>
              )}
            </div>
          </li>

          {hasGrant ? (
            <li className="relative flex gap-4">
              <StepMark current label="2" />
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="text-card font-medium text-primary">确认后果</h3>
                <p
                  role="alert"
                  data-testid="delete-account-warning"
                  className="mt-2 flex gap-2 text-meta leading-6 text-destructive"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {ACCOUNT_DEACTIVATION_WARNING}
                </p>
                <ul
                  className="mt-3 list-disc space-y-1.5 pl-5 text-meta leading-6 text-muted-foreground"
                  data-testid="delete-account-facts"
                >
                  {FACTS.map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
                {coolingDown && cooldownUntil ? (
                  <p
                    className="mt-4 rounded-lg border border-border/70 bg-surface-sunken/50 px-4 py-2.5 text-meta leading-6 text-foreground"
                    data-testid="delete-account-cooldown"
                  >
                    {cooldownMessage(abandonStrike, cooldownUntil)}
                  </p>
                ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (canConfirm) setConfirmOpen(true);
                  }}
                  className="mt-4"
                  data-testid="delete-account-form"
                >
                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={typed}
                      onChange={(event) => setTyped(event.target.value)}
                      placeholder={`请输入「${CONFIRM_PHRASE}」以确认`}
                      aria-label={`请输入「${CONFIRM_PHRASE}」以确认`}
                      className="focus-ring h-9 min-w-0 flex-1 rounded-control border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground"
                    />
                    <Button
                      type="submit"
                      variant="destructive"
                      disabled={!canConfirm}
                      data-testid="delete-account-confirm"
                      className="shrink-0"
                    >
                      {busy ? "处理中…" : ACCOUNT_DEACTIVATION_CONFIRM_LABEL}
                    </Button>
                  </div>
                </form>
                )}
              </div>
            </li>
          ) : null}
        </ol>

        <ReauthenticateDialog
          open={reauthOpen}
          onOpenChange={setReauthOpen}
          onVerified={() => setHasGrant(true)}
        />

        {error ? (
          <p
            role="alert"
            data-testid="delete-account-error"
            className="mt-5 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-2.5 text-meta text-destructive"
          >
            {error}
          </p>
        ) : null}

        <Dialog
          open={confirmOpen}
          onOpenChange={(open) => {
            if (!busy) setConfirmOpen(open);
          }}
        >
          <DialogContent
            role="alertdialog"
            hideClose
            data-testid="delete-account-modal"
            className="max-w-md rounded-xl bg-card"
            onPointerDownOutside={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            <DialogTitle>确定停用账号？</DialogTitle>
            <DialogDescription className="text-sm leading-6 text-muted-foreground">
              停用后 24 小时内仍可在本页取消。已发布内容不会被删除。管理员还需输入邮箱验证码才会生效。
            </DialogDescription>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                data-testid="delete-account-modal-cancel"
                onClick={() => setConfirmOpen(false)}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                data-testid="delete-account-modal-confirm"
                onClick={() => void onConfirm()}
              >
                {busy ? "处理中…" : ACCOUNT_DEACTIVATION_CONFIRM_LABEL}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageSection>
    </ArchetypeFrame>
  );
}
