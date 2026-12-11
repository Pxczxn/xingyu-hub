import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GalaxyManagePage } from "./pages/GalaxyManagePage";

const mocked = vi.hoisted(() => ({
  getBySlug: vi.fn(),
  listJoinRequests: vi.fn(),
  approveJoinRequest: vi.fn(),
  rejectJoinRequest: vi.fn(),
  listContentSubmissions: vi.fn(),
  approveContentSubmission: vi.fn(),
  rejectContentSubmission: vi.fn(),
  update: vi.fn(),
  uploadGalaxyCover: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
}));

vi.mock("@/api/galaxies/galaxies.api", () => ({
  galaxiesApi: {
    getBySlug: mocked.getBySlug,
    listJoinRequests: mocked.listJoinRequests,
    approveJoinRequest: mocked.approveJoinRequest,
    rejectJoinRequest: mocked.rejectJoinRequest,
    listContentSubmissions: mocked.listContentSubmissions,
    approveContentSubmission: mocked.approveContentSubmission,
    rejectContentSubmission: mocked.rejectContentSubmission,
    update: mocked.update,
  },
}));

vi.mock("@/api/files/files.api", () => ({
  filesApi: {
    uploadGalaxyCover: mocked.uploadGalaxyCover,
  },
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: () => ({ isAuthenticated: authState.isAuthenticated }),
}));

function renderManage() {
  render(
    <MemoryRouter initialEntries={["/galaxies/xingyu-official/manage"]}>
      <Routes>
        <Route path="/galaxies/:slug/manage" element={<GalaxyManagePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const MANAGER_GALAXY = {
  id: "g-1",
  slug: "xingyu-official",
  name: "星语",
  official: false,
  memberCount: 12,
  joinMode: "APPROVAL",
  joined: true,
  myRole: "OWNER",
  description: "原简介",
  coverUrl: null,
};

beforeEach(() => {
  authState.isAuthenticated = true;
  mocked.getBySlug.mockReset();
  mocked.listJoinRequests.mockReset();
  mocked.approveJoinRequest.mockReset();
  mocked.rejectJoinRequest.mockReset();
  mocked.listContentSubmissions.mockReset();
  mocked.approveContentSubmission.mockReset();
  mocked.rejectContentSubmission.mockReset();
  mocked.update.mockReset();

  mocked.getBySlug.mockResolvedValue(MANAGER_GALAXY);
  mocked.listJoinRequests.mockResolvedValue([
    {
      id: "req-1",
      galaxyId: "g-1",
      galaxySlug: "xingyu-official",
      galaxyName: "星语",
      message: "很喜欢这个方向",
      status: "PENDING",
      createdAt: "2026-12-10T00:00:00Z",
      applicantUserId: "u-9",
      applicantUsername: "alice",
      applicantDisplayName: "爱丽丝",
      applicantAvatar: null,
    },
  ]);
  mocked.listContentSubmissions.mockResolvedValue([
    {
      id: "sub-1",
      galaxyId: "g-1",
      galaxySlug: "xingyu-official",
      galaxyName: "星语",
      objectType: "ARTICLE",
      objectId: "art-1",
      title: "一篇好文章",
      summary: "摘要",
      submitterId: "u-2",
      submitterName: "bob",
      note: "推荐理由",
      status: "PENDING",
      rejectReason: null,
      createdAt: "2026-12-10T00:00:00Z",
      resolvedAt: null,
    },
  ]);
  mocked.approveJoinRequest.mockResolvedValue(undefined);
  mocked.rejectJoinRequest.mockResolvedValue(undefined);
  mocked.approveContentSubmission.mockResolvedValue(undefined);
  mocked.rejectContentSubmission.mockResolvedValue(undefined);
  mocked.update.mockResolvedValue({ ...MANAGER_GALAXY, name: "新星语" });
});

describe("GalaxyManagePage", () => {
  it("blocks non-managers from accessing the manage workspace", async () => {
    mocked.getBySlug.mockResolvedValue({ ...MANAGER_GALAXY, myRole: "MEMBER" });
    renderManage();
    expect(await screen.findByText("仅星系管理者可访问")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "管理" })).not.toBeInTheDocument();
  });

  it("lets a manager approve a join request", async () => {
    renderManage();
    expect(await screen.findByText("爱丽丝")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "通过" }));
    await waitFor(() =>
      expect(mocked.approveJoinRequest).toHaveBeenCalledWith("xingyu-official", "req-1"),
    );
    expect(await screen.findByText("暂无待审入群申请")).toBeInTheDocument();
  });

  it("lets a manager reject a content submission with a required reason", async () => {
    renderManage();
    await userEvent.click(await screen.findByRole("button", { name: /内容审核/ }));
    expect(await screen.findByRole("link", { name: "一篇好文章" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "拒绝" }));
    await userEvent.type(screen.getByLabelText("拒绝理由"), "与本星系主题不符");
    await userEvent.click(screen.getByRole("button", { name: "确认拒绝" }));
    await waitFor(() =>
      expect(mocked.rejectContentSubmission).toHaveBeenCalledWith(
        "xingyu-official",
        "sub-1",
        "与本星系主题不符",
      ),
    );
  });

  it("lets a manager update galaxy settings", async () => {
    renderManage();
    await userEvent.click(await screen.findByRole("button", { name: "星系设置" }));
    const nameInput = await screen.findByLabelText("星系名称");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "新星语");
    await userEvent.click(screen.getByRole("button", { name: "直接加入" }));
    await userEvent.click(screen.getByRole("button", { name: "保存设置" }));
    await waitFor(() =>
      expect(mocked.update).toHaveBeenCalledWith("xingyu-official", {
        name: "新星语",
        description: "原简介",
        coverUrl: null,
        joinMode: "OPEN",
      }),
    );
    expect(await screen.findByText("星系设置已保存。")).toBeInTheDocument();
  });
});
