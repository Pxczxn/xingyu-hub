import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usersApi } from "@/api/users/users.api";
import type { ProfileDetail } from "@/api/users/users.types";
import { sessionsApi } from "@/api/settings/sessions.api";
import { ApiError } from "@/api/client";
import { SettingsPrivacyPage } from "./pages/SettingsPrivacyPage";

/*
 * /settings/privacy behaviour: load, instant PATCH, error handling.
 *
 * The page renders exactly ONE privacy control (followersVisibility) because it
 * is the only one with a working contract. Dead preference keys are covered by
 * the "does not render dead keys" test below.
 */

vi.mock("@/api/users/users.api", () => ({
  usersApi: {
    getMyProfile: vi.fn(),
    updateMyPrivacy: vi.fn(),
    updateMyProfile: vi.fn(),
    getProfile: vi.fn(),
    getUserWorks: vi.fn(),
    followUser: vi.fn(),
    unfollowUser: vi.fn(),
  },
}));

// 登录会话已并入本页，会话区块会请求 sessionsApi.list，需一并 mock。
vi.mock("@/api/settings/sessions.api", () => ({
  sessionsApi: { list: vi.fn(), revoke: vi.fn(), revokeOthers: vi.fn() },
}));

const mocked = vi.mocked(usersApi);

function profile(overrides: Partial<ProfileDetail> = {}): ProfileDetail {
  return {
    username: "tester",
    displayName: "测试昵称",
    followersVisibility: "PRIVATE",
    lockVersion: 3,
    ...overrides,
  };
}

beforeEach(() => {
  mocked.getMyProfile.mockReset();
  mocked.updateMyPrivacy.mockReset();
  vi.mocked(sessionsApi.list).mockReset();
  vi.mocked(sessionsApi.list).mockResolvedValue([]);
});

describe("SettingsPrivacyPage — load", () => {
  it("reflects the stored followers visibility", async () => {
    mocked.getMyProfile.mockResolvedValue(profile({ followersVisibility: "PUBLIC" }));

    render(<SettingsPrivacyPage />);

    expect(await screen.findByLabelText("公开")).toBeChecked();
    expect(screen.getByLabelText("仅自己")).not.toBeChecked();
  });

  it("defaults to private when the backend omits the field", async () => {
    mocked.getMyProfile.mockResolvedValue(profile({ followersVisibility: undefined }));

    render(<SettingsPrivacyPage />);

    expect(await screen.findByLabelText("仅自己")).toBeChecked();
  });

  it("has no save button — the control is the commitment", async () => {
    mocked.getMyProfile.mockResolvedValue(profile());

    render(<SettingsPrivacyPage />);

    await screen.findByLabelText("仅自己");
    expect(screen.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
  });

  it("surfaces a load failure and offers a retry", async () => {
    mocked.getMyProfile.mockRejectedValueOnce(
      new ApiError({
        type: "about:blank",
        title: "x",
        status: 500,
        detail: "boom",
        code: "INTERNAL_ERROR",
      }),
    );

    render(<SettingsPrivacyPage />);
    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();

    mocked.getMyProfile.mockResolvedValueOnce(profile({ followersVisibility: "PUBLIC" }));
    await userEvent.click(screen.getByRole("button", { name: "重新加载" }));

    expect(await screen.findByLabelText("公开")).toBeChecked();
  });
});

describe("SettingsPrivacyPage — instant apply", () => {
  it("sends the changed followers visibility on select", async () => {
    mocked.getMyProfile.mockResolvedValue(profile({ followersVisibility: "PRIVATE" }));
    mocked.updateMyPrivacy.mockResolvedValue(profile({ followersVisibility: "PUBLIC" }));

    render(<SettingsPrivacyPage />);

    await userEvent.click(await screen.findByLabelText("公开"));

    await waitFor(() => {
      expect(mocked.updateMyPrivacy).toHaveBeenCalledWith({ followersVisibility: "PUBLIC" });
    });
    expect(screen.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
  });

  it("does not send a request when the already-selected value is clicked", async () => {
    mocked.getMyProfile.mockResolvedValue(profile({ followersVisibility: "PUBLIC" }));

    render(<SettingsPrivacyPage />);

    await userEvent.click(await screen.findByLabelText("公开"));

    expect(mocked.updateMyPrivacy).not.toHaveBeenCalled();
  });

  it("reverts the selection and explains a save failure", async () => {
    mocked.getMyProfile.mockResolvedValue(profile({ followersVisibility: "PRIVATE" }));
    mocked.updateMyPrivacy.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "请求参数无效",
        status: 400,
        detail: "followersVisibility: 可见性值无效",
        code: "VALIDATION_FAILED",
      }),
    );

    render(<SettingsPrivacyPage />);

    await userEvent.click(await screen.findByLabelText("公开"));

    const error = await screen.findByTestId("privacy-save-error");
    expect(error).toHaveTextContent("可见性值无效");
    expect(screen.getByLabelText("仅自己")).toBeChecked();
    expect(screen.getByLabelText("公开")).not.toBeChecked();
  });
});

describe("SettingsPrivacyPage — no fake controls", () => {
  it("renders no dead preference keys and no unimplemented sections", async () => {
    mocked.getMyProfile.mockResolvedValue(profile());

    render(<SettingsPrivacyPage />);
    await screen.findByLabelText("仅自己");

    // These have no working contract and must not be exposed as switches.
    expect(screen.queryByText(/搜索历史/)).not.toBeInTheDocument();
    expect(screen.queryByText(/个性化推荐/)).not.toBeInTheDocument();
    expect(screen.queryByText(/通知/)).not.toBeInTheDocument();
    // 不再有「修改密码」入口（后端无自助改密接口）。会话区描述里出现的
    // 「修改密码」只是引导文案，不是控件，故按可交互元素断言。
    expect(
      screen.queryByRole("button", { name: /修改密码/ }) ??
        screen.queryByRole("link", { name: /修改密码/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/邮箱/)).not.toBeInTheDocument();
  });
});
