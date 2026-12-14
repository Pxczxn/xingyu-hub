import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import { ApiError } from "@/api/client";
import type {
  GalaxyContentSubmission,
  GalaxyJoinRequest,
  GalaxyWorkbenchOverview,
} from "@/api/galaxies/galaxies.types";
import { GalaxyWorkbenchGovernancePage } from "./GalaxyWorkbenchGovernancePage";

vi.mock("@/api/galaxies/galaxies.api", () => ({
  galaxiesApi: {
    listMyWorkbenches: vi.fn(),
    getWorkbenchOverview: vi.fn(),
    listMembers: vi.fn(),
    listBans: vi.fn(),
    listAuditLogs: vi.fn(),
    listJoinRequests: vi.fn(),
    listContentSubmissions: vi.fn(),
    approveJoinRequest: vi.fn(),
    rejectJoinRequest: vi.fn(),
    approveContentSubmission: vi.fn(),
    rejectContentSubmission: vi.fn(),
    updateMemberRoleV2: vi.fn(),
    unbanMember: vi.fn(),
  },
}));

const mockedApi = vi.mocked(galaxiesApi);

const OVERVIEW: GalaxyWorkbenchOverview = {
  galaxyId: "g-1",
  slug: "xingyu-official",
  name: "星语",
  description: null,
  coverUrl: null,
  official: true,
  status: "ACTIVE",
  defaultLicense: "ALL_RIGHTS_RESERVED",
  myRole: "OWNER",
  capabilities: [
    "workbench:view",
    "content:curate",
    "content:announce",
    "content:collection",
    "member:manage",
    "member:ban",
    "role:manage_admin",
    "galaxy:settings",
    "galaxy:lifecycle",
    "audit:view",
  ],
  memberCount: 1,
  contentCount: 0,
  pendingJoinRequests: 1,
  pendingSubmissions: 1,
  todos: [],
  announcements: [],
};

const JOIN_REQUEST: GalaxyJoinRequest = {
  id: "jr-1",
  galaxyId: "g-1",
  galaxySlug: "xingyu-official",
  galaxyName: "星语",
  message: "想和大家一起读文章。",
  status: "PENDING",
  createdAt: "2026-12-13T10:00:00Z",
  applicantUserId: "u-9",
  applicantUsername: "reader",
  applicantDisplayName: "读者小王",
  applicantAvatar: null,
};

const SUBMISSION: GalaxyContentSubmission = {
  id: "sub-1",
  galaxyId: "g-1",
  galaxySlug: "xingyu-official",
  galaxyName: "星语",
  objectType: "ARTICLE",
  objectId: "art-1",
  title: "一篇值得读的文章",
  summary: null,
  submitterId: "u-2",
  submitterName: "阿梨",
  note: "推荐给新读者",
  status: "PENDING",
  rejectReason: null,
  createdAt: "2026-12-13T11:00:00Z",
  resolvedAt: null,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/galaxies/xingyu-official/workbench/governance"]}>
      <Routes>
        <Route
          path="/galaxies/:slug/workbench/governance"
          element={<GalaxyWorkbenchGovernancePage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GalaxyWorkbenchGovernancePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listMyWorkbenches.mockResolvedValue([]);
    mockedApi.getWorkbenchOverview.mockResolvedValue(OVERVIEW);
    mockedApi.listMembers.mockResolvedValue([
      {
        userId: "u-1",
        username: "xchen",
        displayName: "xchen",
        role: "OWNER",
        joinedAt: "2026-11-29T10:00:00Z",
        avatar: null,
      },
    ]);
    mockedApi.listBans.mockResolvedValue([]);
    mockedApi.listAuditLogs.mockResolvedValue([]);
    mockedApi.listJoinRequests.mockResolvedValue([]);
    mockedApi.listContentSubmissions.mockResolvedValue([]);
  });

  it("approves a join request and tells the reviewer what happened", async () => {
    mockedApi.listJoinRequests.mockResolvedValue([JOIN_REQUEST]);
    mockedApi.approveJoinRequest.mockResolvedValue(undefined);

    renderPage();
    const user = userEvent.setup();

    expect(await screen.findByText("读者小王")).toBeInTheDocument();
    expect(screen.getByText("想和大家一起读文章。")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "通过" }));

    await waitFor(() => {
      expect(mockedApi.approveJoinRequest).toHaveBeenCalledWith("xingyu-official", "jr-1");
    });
    expect(await screen.findByText("已通过 读者小王 的入群申请。")).toBeInTheDocument();
    expect(screen.queryByText("读者小王")).not.toBeInTheDocument();
  });

  it("requires a reason before rejecting a content submission", async () => {
    mockedApi.listContentSubmissions.mockResolvedValue([SUBMISSION]);
    mockedApi.rejectContentSubmission.mockResolvedValue(undefined);

    renderPage();
    const user = userEvent.setup();

    expect(await screen.findByText("一篇值得读的文章")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "驳回" }));
    const confirm = screen.getByRole("button", { name: "确认驳回" });
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText("驳回理由"), "与星系主题不符");
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    await waitFor(() => {
      expect(mockedApi.rejectContentSubmission).toHaveBeenCalledWith(
        "xingyu-official",
        "sub-1",
        "与星系主题不符",
      );
    });
    expect(await screen.findByText("已驳回该投稿。")).toBeInTheDocument();
  });

  it("surfaces the backend's reason instead of swallowing a failed action", async () => {
    mockedApi.listJoinRequests.mockResolvedValue([JOIN_REQUEST]);
    mockedApi.approveJoinRequest.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        status: 403,
        title: "拒绝",
        detail: "仅管理员或星主可执行此操作",
        code: "AUTH_FORBIDDEN",
      }),
    );

    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "通过" }));

    expect(await screen.findByText("仅管理员或星主可执行此操作")).toBeInTheDocument();
    // 失败后申请仍留在队列里，不会被乐观移除。
    expect(screen.getByText("读者小王")).toBeInTheDocument();
  });
});
