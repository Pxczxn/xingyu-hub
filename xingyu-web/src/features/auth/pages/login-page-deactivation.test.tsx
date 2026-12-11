import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@/api/client";
import { authApi } from "@/api/auth/auth.api";
import type { PublicConfig } from "@/api/auth/auth.types";
import { AuthProvider } from "@/features/auth/auth.store";
import { clearPublicConfigCache } from "@/lib/public-config";
import { LoginPage } from "./LoginPage";

vi.mock("@/api/auth/auth.api", () => ({
  authApi: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getPublicConfig: vi.fn(),
    getCaptcha: vi.fn(),
    register: vi.fn(),
    cancelDeactivation: vi.fn(),
    requestReactivation: vi.fn(),
  },
}));

const CONFIG = {
  registration: {
    enabled: true,
    verifyEmail: false,
    verifyPhone: false,
    needAudit: false,
    defaultRole: "USER",
    captchaEnabled: false,
  },
  login: { rememberMe: true, captchaEnabled: false, captchaType: "math", maxRetryCount: 5 },
  sms: { enabled: false },
  siteName: "星语",
} as unknown as PublicConfig;

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  clearPublicConfigCache();
  vi.mocked(authApi.getPublicConfig).mockResolvedValue(CONFIG);
});

describe("LoginPage — deactivation recovery", () => {
  it("lets the reader cancel deactivation when login is blocked in the 24–36h window", async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "账号已停用，可在登录页取消",
        status: 403,
        detail: "账号已停用。36 小时内可在本页取消停用。",
        code: "ACCOUNT_DEACTIVATION_LOGIN_CANCEL",
      }),
    );
    vi.mocked(authApi.cancelDeactivation).mockResolvedValue(undefined);
    renderLogin();
    await user.type(await screen.findByLabelText("账号"), "a@example.com");
    await user.type(screen.getByLabelText("密码"), "Abcd1234!");
    await user.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("button", { name: "取消停用" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "取消停用" }));
    expect(await screen.findByTestId("login-deactivation-cancelled")).toHaveTextContent("已取消停用");
    expect(authApi.cancelDeactivation).toHaveBeenCalledWith({
      login: "a@example.com",
      password: "Abcd1234!",
    });
  });

  it("only offers an apply action after 36 hours", async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "账号已停用，请申请恢复",
        status: 403,
        detail: "账号已停用超过 36 小时，请申请恢复。",
        code: "ACCOUNT_DEACTIVATION_APPLY",
      }),
    );
    vi.mocked(authApi.requestReactivation).mockResolvedValue({ status: "PENDING" });
    renderLogin();
    await user.type(await screen.findByLabelText("账号"), "a@example.com");
    await user.type(screen.getByLabelText("密码"), "Abcd1234!");
    await user.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("button", { name: "申请恢复" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "申请恢复" }));
    expect(await screen.findByTestId("login-deactivation-applied")).toHaveTextContent("恢复申请已提交");
    expect(authApi.requestReactivation).toHaveBeenCalled();
    expect(authApi.cancelDeactivation).not.toHaveBeenCalled();
  });

  it("offers apply after a repeated-invalid-operation ban", async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "账号已封禁",
        status: 403,
        detail: "因多次无效操作已被封禁，请申请解禁。",
        code: "ACCOUNT_BANNED",
      }),
    );
    vi.mocked(authApi.requestReactivation).mockResolvedValue({ status: "PENDING" });
    renderLogin();
    await user.type(await screen.findByLabelText("账号"), "a@example.com");
    await user.type(screen.getByLabelText("密码"), "Abcd1234!");
    await user.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByTestId("login-error")).toHaveTextContent("多次无效操作");
    expect(await screen.findByRole("button", { name: "申请恢复" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "申请恢复" }));
    expect(await screen.findByTestId("login-deactivation-applied")).toHaveTextContent("恢复申请已提交");
    expect(authApi.requestReactivation).toHaveBeenCalled();
  });
});
