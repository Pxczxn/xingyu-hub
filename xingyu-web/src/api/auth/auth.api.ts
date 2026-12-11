/*
 * Auth domain API (extracted from the Legacy community API module — NOT the whole file).
 * All endpoints keep the real /api/v1/* contract; the satoken header behaviour is
 * unchanged and handled by api/client.ts.
 */
import { apiRequest } from "@/api/client";
import type {
  CaptchaResult,
  LoginPayload,
  LoginResult,
  MeAccount,
  PasswordRecoveryResult,
  PublicConfig,
  RegisterPayload,
  RegisterResult,
  ConfirmAccountDeactivationResult,
  ReportEmailChangeResult,
  ResendEmailResult,
  SmsRegisterResult,
  VerifyEmailResult,
} from "./auth.types";

export const authApi = {
  getPublicConfig: (): Promise<PublicConfig> => apiRequest<PublicConfig>("/api/v1/public/config"),

  getCaptcha: (): Promise<CaptchaResult> => apiRequest<CaptchaResult>("/api/v1/auth/captcha"),

  /*
   * A 401 from /auth/login answers "these credentials are wrong", not "the
   * session in this browser died": /login has no "already signed in" guard, so a
   * signed-in user can open it in another tab and typo their password. Clearing
   * the token here used to sign the whole browser out. (Audit 2026-11-10, A1)
   */
  login: (payload: LoginPayload): Promise<LoginResult> =>
    apiRequest<LoginResult>("/api/v1/auth/login", {
      method: "POST",
      body: payload,
      clearTokenOn401: false,
    }),

  register: (payload: RegisterPayload, idempotencyKey?: string): Promise<RegisterResult> =>
    apiRequest<RegisterResult>("/api/v1/auth/register", {
      method: "POST",
      body: payload,
      idempotencyKey,
    }),

  logout: (): Promise<void> => apiRequest<void>("/api/v1/auth/logout", { method: "POST" }),

  getMe: (): Promise<MeAccount> => apiRequest<MeAccount>("/api/v1/me"),

  verifyEmail: (token: string): Promise<VerifyEmailResult> =>
    apiRequest<VerifyEmailResult>("/api/v1/auth/email/verify", {
      method: "POST",
      body: { token },
    }),

  /**
   * 报告「非本人发起的邮箱换绑」（2026-11-28）。
   * 后端冻结 pending 申请并撤销全部会话，但**不改邮箱**——告警链接只授予冻结能力。
   */
  reportEmailChange: (token: string): Promise<ReportEmailChangeResult> =>
    apiRequest<ReportEmailChangeResult>("/api/v1/auth/email/change/report", {
      method: "POST",
      body: { token },
    }),

  confirmAccountDeactivation: (token: string): Promise<ConfirmAccountDeactivationResult> =>
    apiRequest<ConfirmAccountDeactivationResult>("/api/v1/auth/account/deactivate/confirm", {
      method: "POST",
      body: { token },
    }),

  resendEmailVerification: (email?: string): Promise<ResendEmailResult> =>
    apiRequest<ResendEmailResult>("/api/v1/auth/email/resend", {
      method: "POST",
      body: email ? { email } : undefined,
    }),

  requestPasswordRecovery: (login: string): Promise<PasswordRecoveryResult> =>
    apiRequest<PasswordRecoveryResult>("/api/v1/auth/password-recovery", {
      method: "POST",
      body: { login },
    }),

  resetPassword: (payload: { token: string; password: string }): Promise<void> =>
    apiRequest<void>("/api/v1/auth/password-reset", { method: "POST", body: payload }),

  resetPasswordWithCode: (payload: { login: string; code: string; password: string }): Promise<void> =>
    apiRequest<void>("/api/v1/auth/password-reset", { method: "POST", body: payload }),

  changePassword: (payload: { currentPassword: string; newPassword: string }): Promise<void> =>
    apiRequest<void>("/api/v1/me/password/change", { method: "POST", body: payload }),

  forceChangePassword: (newPassword: string): Promise<void> =>
    apiRequest<void>("/api/v1/me/password/force-change", {
      method: "POST",
      body: { newPassword },
    }),

  sendRegisterSms: (phone: string): Promise<SmsRegisterResult> =>
    apiRequest<SmsRegisterResult>("/api/v1/auth/sms/register", {
      method: "POST",
      body: { phone },
    }),

  cancelDeactivation: (payload: { login: string; password: string }): Promise<void> =>
    apiRequest<void>("/api/v1/auth/account/deactivation/cancel", {
      method: "POST",
      body: payload,
      persistToken: false,
      clearTokenOn401: false,
    }),

  requestReactivation: (payload: { login: string; password: string }): Promise<{ status: string }> =>
    apiRequest<{ status: string }>("/api/v1/auth/account/deactivation/reactivation-request", {
      method: "POST",
      body: payload,
      persistToken: false,
      clearTokenOn401: false,
    }),
};
