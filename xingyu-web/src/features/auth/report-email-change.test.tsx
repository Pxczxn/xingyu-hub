import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { authApi } from "@/api/auth/auth.api";
import { TOKEN_KEY } from "@/lib/storage";
import { ReportEmailChangePage } from "./pages/ReportEmailChangePage";

// recent-auth.ts 的 key 未导出，测试用 its documented literal（见 recent-auth.ts:15）。
const RECENT_AUTH_KEY = "xingyu-recent-auth";

/*
 * 报告「非本人换绑」页（2026-11-28）。
 *
 * 关键契约（页面文案必须如实反映，不能说成「已撤销更换 / 邮箱已改回」）：
 *   - 后端只冻结 pending 申请 + 撤销全部会话，邮箱从头到尾没变；
 *   - 会话被撤销 → 本地 token 与 reauth grant 必须清空；
 *   - 报告端点用 consumeOnce 原子消费 token → StrictMode 双 mount 只能发一次 POST。
 */
vi.mock("@/api/auth/auth.api", () => ({
  authApi: { reportEmailChange: vi.fn() },
}));

const mocked = vi.mocked(authApi);

function renderAt(search: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[`/report-email-change${search}`]}>
      <ReportEmailChangePage />
    </MemoryRouter>
  );
  return strict ? render(<StrictMode>{tree}</StrictMode>) : render(tree);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem(TOKEN_KEY, "stale-token");
  sessionStorage.setItem(RECENT_AUTH_KEY, JSON.stringify({ id: "ra-1", expiresAt: "2999-01-01T00:00:00Z" }));
});

describe("ReportEmailChangePage", () => {
  it("reports the token automatically and states the change was frozen without claiming the email changed", async () => {
    mocked.reportEmailChange.mockResolvedValue({ status: "FROZEN" });
    renderAt("?token=alert-1");

    expect(await screen.findByRole("heading", { name: "已冻结本次邮箱换绑" })).toBeInTheDocument();
    expect(screen.getByText(/确认链接不再有效/)).toBeInTheDocument();
    expect(screen.getByText(/登录邮箱没有变化/)).toBeInTheDocument();
    expect(screen.queryByText(/邮箱已改回/)).not.toBeInTheDocument();
    expect(mocked.reportEmailChange).toHaveBeenCalledWith("alert-1");
  });

  it("clears the local session token and reauth grant after sessions were revoked", async () => {
    mocked.reportEmailChange.mockResolvedValue({ status: "FROZEN" });
    renderAt("?token=alert-1");

    await screen.findByRole("heading", { name: "已冻结本次邮箱换绑" });
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(sessionStorage.getItem(RECENT_AUTH_KEY)).toBeNull();
  });

  it("sends the report exactly once under StrictMode", async () => {
    mocked.reportEmailChange.mockResolvedValue({ status: "FROZEN" });
    renderAt("?token=alert-1", true);

    await screen.findByRole("heading", { name: "已冻结本次邮箱换绑" });
    await waitFor(() => expect(mocked.reportEmailChange).toHaveBeenCalledTimes(1));
  });

  it("shows an error state and leaves the local session alone when the token is rejected", async () => {
    mocked.reportEmailChange.mockRejectedValue(new Error("bad token"));
    renderAt("?token=bad");

    expect(await screen.findByRole("heading", { name: "报告未能完成" })).toBeInTheDocument();
    expect(screen.getByText(/没有因为本次报告而发生变化/)).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe("stale-token");
  });

  it("does not call the API and shows the error state when no token is present", () => {
    renderAt("");

    expect(screen.getByRole("heading", { name: "报告未能完成" })).toBeInTheDocument();
    expect(mocked.reportEmailChange).not.toHaveBeenCalled();
  });
});
