/*
 * Account security & data-sovereignty API (Phase 3H).
 *
 * These four capabilities were verified against the real backend controllers
 * (`CommunityMeController`, `CommunityAuthController`, `RecentAuthenticationService`).
 * All four are FULL self-service endpoints — none of them requires a human/ops
 * gate, which is worth stating because V2's own settings navigation previously
 * claimed the opposite (see the note in SettingsNav.tsx, corrected in this phase).
 *
 *   POST /api/v1/auth/re-authenticate             -> { recentAuthId, expiresAt }
 *   POST /api/v1/me/email/change                  -> { currentEmail, pendingEmail, mailPending }
 *   GET  /api/v1/me/data-export                   -> arbitrary JSON snapshot
 *   POST /api/v1/me/account/deletion-request      -> 204 或 202 PENDING_EMAIL_CONFIRMATION
 */
import { apiRequest } from "@/api/client";
import type {
  AccountDeletionResult,
  ChangeEmailResult,
  DataExportPayload,
  RecentAuthGrant,
} from "./account.types";

export const accountApi = {
  /**
   * Re-authenticate with the current password to mint a short-lived grant.
   *
   * `reAuthenticate` in RecentAuthenticationService inserts a row valid for
   * **15 minutes** and returns `{ recentAuthId, expiresAt }`. The grant is bound
   * to BOTH the user AND the session id, so it cannot be replayed from another
   * session and dies with the session.
   *
   * ⚠️ `persistToken: false` — the response has no session `token`, but the
   * client's default behaviour would still try to harvest one from a `token`
   * body field. Keeping the default here is fine (there is no such field), but
   * we set it explicitly so a future added field cannot silently clobber the
   * session token.
   *
   * ⚠️ `clearTokenOn401: false` — a 401 here is 「密码错了」, not 「会话死了」
   * (`AUTH_INVALID_CREDENTIALS`). The caller is already signed in; treating that
   * 401 as a dead session used to bounce them to /login right after 验证.
   */
  reAuthenticate: (password: string): Promise<RecentAuthGrant> =>
    apiRequest<RecentAuthGrant>("/api/v1/auth/re-authenticate", {
      method: "POST",
      body: { password },
      persistToken: false,
      clearTokenOn401: false,
    }),

  /**
   * Request an email change. Requires a valid recent-auth grant in the
   * `X-Recent-Auth` header — without it the backend answers 403 AUTH_FORBIDDEN
   * 「请先完成身份再认证」 (RecentAuthenticationService:48-57).
   *
   * ⚠️ This does NOT change the email immediately. The backend issues a
   * verification token to the NEW address and returns `mailPending`. The change
   * only takes effect after that link is followed, so the UI must not claim the
   * email has changed. `mailPending: false` means the confirmation mail could
   * NOT be delivered — the current email stays valid and the caller must say so
   * rather than implying success.
   */
  changeEmail: (
    payload: { newEmail: string; password: string },
    recentAuthId?: string,
  ): Promise<ChangeEmailResult> =>
    apiRequest<ChangeEmailResult>("/api/v1/me/email/change", {
      method: "POST",
      body: payload,
      headers: recentAuthId ? { "X-Recent-Auth": recentAuthId } : undefined,
      persistToken: false,
    }),

  /**
   * A JSON snapshot of the caller's own data (`DataExportService.export`):
   * profile, articles, collections, comments, likes, bookshelf, readingHistory,
   * each capped at 200 rows.
   *
   * ⚠️ There is no server-side file/zip endpoint — the payload IS the export.
   * The UI downloads it client-side as a JSON blob.
   */
  getDataExport: (): Promise<DataExportPayload> =>
    apiRequest<DataExportPayload>("/api/v1/me/data-export", { persistToken: false }),

  /**
   * Request account **deactivation** — this is NOT a deletion.
   *
   * ⚠️ Read `requestAccountDeletion` before describing this to a user: it does
   * NOT delete anything. It sets `user.status = "SUSPENDED"` and returns 204.
   * Articles, comments, moments, messages, collections and follows are all left
   * exactly as they are — there is no erasure job and no anonymisation anywhere
   * in the codebase. So the UI must say "停用" honestly instead of promising
   * irreversible deletion — and must warn that the caller has no way back
   * through the UI.
   *
   * What DOES stop working immediately after deactivation (enforced at auth
   * time by checking `user.status`, not by bulk-revoking anything):
   *   - logging in
   *   - every session on every device (`requireActiveSession`)
   *   - every issued API Token (`requireActiveToken`, hardened this round —
   *     it previously did NOT check account status)
   *
   * 2026-10-08: requires a **fresh, unused** re-auth grant in `X-Recent-Auth`.
   * The server consumes the grant atomically, so one grant deactivates once —
   * a leaked grant id cannot be replayed, and a long-lived session alone is
   * not enough. Without a valid grant the endpoint answers 403 AUTH_FORBIDDEN.
   */
  requestAccountDeletion: (recentAuthId?: string): Promise<AccountDeletionResult> =>
    apiRequestAccountDeletion(recentAuthId),

  cancelDeactivation: (): Promise<void> =>
    apiRequest<void>("/api/v1/me/account/deactivation/cancel", {
      method: "POST",
      persistToken: false,
    }),

  confirmDeactivationCode: (code: string): Promise<{ status: string }> =>
    apiRequest<{ status: string }>("/api/v1/me/account/deactivation/confirm", {
      method: "POST",
      body: { code },
      persistToken: false,
    }),

  resendDeactivationCode: (): Promise<{ mailPending: boolean }> =>
    apiRequest<{ mailPending: boolean }>("/api/v1/me/account/deactivation/resend-code", {
      method: "POST",
      persistToken: false,
    }),

  abandonDeactivationCode: (): Promise<{
    strike: number;
    cooldownUntil: string | null;
    banned: boolean;
  }> =>
    apiRequest<{ strike: number; cooldownUntil: string | null; banned: boolean }>(
      "/api/v1/me/account/deactivation/abandon-code",
      {
        method: "POST",
        persistToken: false,
      },
    ),
};

/**
 * Kept as a separate function so the 204 → `{ requested: true }` shaping has one
 * home. `apiRequest<void>` resolves to `undefined` on 204, which is awkward to
 * assert on and easy to mistake for "nothing happened".
 */
async function apiRequestAccountDeletion(recentAuthId?: string): Promise<AccountDeletionResult> {
  const data = await apiRequest<{ status?: string; mailPending?: boolean } | undefined>(
    "/api/v1/me/account/deletion-request",
    {
      method: "POST",
      headers: recentAuthId ? { "X-Recent-Auth": recentAuthId } : undefined,
      persistToken: false,
    },
  );
  const payload = unwrapDeletionPayload(data);
  if (payload?.status === "PENDING_EMAIL_CONFIRMATION") {
    return { requested: true, pendingEmail: true, mailPending: Boolean(payload.mailPending) };
  }
  return { requested: true };
}

function unwrapDeletionPayload(
  data: unknown,
): { status?: string; mailPending?: boolean } | undefined {
  if (!data || typeof data !== "object") return undefined;
  const record = data as Record<string, unknown>;
  if (typeof record.status === "string") {
    return { status: record.status, mailPending: Boolean(record.mailPending) };
  }
  const inner = record.data;
  if (inner && typeof inner === "object") {
    const nested = inner as Record<string, unknown>;
    if (typeof nested.status === "string") {
      return { status: nested.status, mailPending: Boolean(nested.mailPending) };
    }
  }
  return undefined;
}
