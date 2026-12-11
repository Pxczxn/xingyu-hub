import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArchetypeFrame } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { ReauthenticateDialog } from "@/features/settings/ReauthenticateDialog";

/*
 * /settings/security/re-authenticate (Phase 3H).
 *
 * Why this page is a prerequisite, not a nicety: two endpoints refuse without an
 * `X-Recent-Auth` grant (403 「请先完成身份再认证」) —
 *   - `POST /me/email/change`     (2026-10-08: still checks only)
 *   - `POST /me/account/deletion-request` (2026-10-08: additionally CONSUMES it)
 * The dialog mints one from the current password and stores it in sessionStorage
 * for 15 minutes (the backend's `VALID_MINUTES`).
 *
 * Call sites (email / API Token / 停用账号) open `ReauthenticateDialog` in place.
 * This route remains for deep links and `?returnTo=`.
 *
 * It accepts an optional `?returnTo=` so a bookmark can bounce here and get
 * them back. Only a known-safe relative path is honoured; an absolute URL is
 * ignored, so the parameter cannot be used as an open redirect.
 */

const ALLOWED_RETURN_PREFIXES = ["/settings/"];

/** Returns the path only when it is a same-site `/settings/...` route. */
export function safeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  // Reject protocol-relative (`//evil.com`) and absolute URLs outright.
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\")) return null;
  return ALLOWED_RETURN_PREFIXES.some((prefix) => value.startsWith(prefix)) ? value : null;
}

export function SettingsReauthenticatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get("returnTo"));
  const [open, setOpen] = useState(true);
  const [done, setDone] = useState(false);
  const verifiedRef = useRef(false);

  if (done && !returnTo) {
    return (
      <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
        <PageState
          kind="empty"
          title="身份验证成功"
          description="验证结果 15 分钟内有效，现在可以修改邮箱或停用账号了。"
        />
        <p className="text-center">
          <Link
            to="/settings/security/email"
            className="focus-ring rounded-sm text-meta text-accent-strong hover:underline"
          >
            去修改邮箱
          </Link>
        </p>
      </ArchetypeFrame>
    );
  }

  return (
    <ArchetypeFrame skeleton="SK5" header="shell" density="loose">
      <ReauthenticateDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next && !verifiedRef.current) {
            navigate(returnTo ?? "/settings", { replace: true });
          }
        }}
        onVerified={() => {
          verifiedRef.current = true;
          setDone(true);
          if (returnTo) navigate(returnTo, { replace: true });
        }}
      />
    </ArchetypeFrame>
  );
}
