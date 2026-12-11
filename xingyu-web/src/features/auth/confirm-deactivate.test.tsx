import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { authApi } from "@/api/auth/auth.api";
import { TOKEN_KEY } from "@/lib/storage";
import { ConfirmDeactivatePage } from "./pages/ConfirmDeactivatePage";

const RECENT_AUTH_KEY = "xingyu-recent-auth";

vi.mock("@/api/auth/auth.api", () => ({
  authApi: { confirmAccountDeactivation: vi.fn() },
}));

const mocked = vi.mocked(authApi);

function renderAt(search: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[`/confirm-deactivate${search}`]}>
      <ConfirmDeactivatePage />
    </MemoryRouter>
  );
  return strict ? render(<StrictMode>{tree}</StrictMode>) : render(tree);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem(TOKEN_KEY, "stale-token");
  sessionStorage.setItem(
    RECENT_AUTH_KEY,
    JSON.stringify({ id: "ra-1", expiresAt: "2999-01-01T00:00:00Z" }),
  );
});

describe("ConfirmDeactivatePage", () => {
  it("confirms the token and states the account is deactivated", async () => {
    mocked.confirmAccountDeactivation.mockResolvedValue({ status: "DEACTIVATED" });
    renderAt("?token=deact-1");

    expect(await screen.findByRole("heading", { name: "账号已停用" })).toBeInTheDocument();
    expect(mocked.confirmAccountDeactivation).toHaveBeenCalledWith("deact-1");
  });

  it("clears the local session after deactivation", async () => {
    mocked.confirmAccountDeactivation.mockResolvedValue({ status: "DEACTIVATED" });
    renderAt("?token=deact-1");

    await screen.findByRole("heading", { name: "账号已停用" });
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(sessionStorage.getItem(RECENT_AUTH_KEY)).toBeNull();
  });

  it("sends the confirm request exactly once under StrictMode", async () => {
    mocked.confirmAccountDeactivation.mockResolvedValue({ status: "DEACTIVATED" });
    renderAt("?token=deact-1", true);

    await screen.findByRole("heading", { name: "账号已停用" });
    await waitFor(() => expect(mocked.confirmAccountDeactivation).toHaveBeenCalledTimes(1));
  });

  it("shows an error and leaves the session when the token is rejected", async () => {
    mocked.confirmAccountDeactivation.mockRejectedValue(new Error("bad token"));
    renderAt("?token=bad");

    expect(await screen.findByRole("heading", { name: "确认未能完成" })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe("stale-token");
  });
});
