import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxyWorkbenchOverview } from "@/api/galaxies/galaxies.types";
import { GalaxyWorkbenchOverviewPage } from "./GalaxyWorkbenchOverviewPage";

vi.mock("@/api/galaxies/galaxies.api", () => ({
  galaxiesApi: {
    listMyWorkbenches: vi.fn(),
    getWorkbenchOverview: vi.fn(),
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
    "galaxy:transfer_owner",
    "audit:view",
  ],
  memberCount: 7,
  contentCount: 3,
  pendingJoinRequests: 2,
  pendingSubmissions: 1,
  todos: [],
  announcements: [
    {
      id: "ann-1",
      galaxyId: "g-1",
      authorId: "u-1",
      title: "欢迎加入",
      body: "请先读一遍社区公约。",
      pinned: true,
      visibility: "PUBLIC",
      status: "PUBLISHED",
      createdAt: "2026-12-01T10:00:00Z",
    },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/galaxies/xingyu-official/workbench"]}>
      <Routes>
        <Route path="/galaxies/:slug/workbench" element={<GalaxyWorkbenchOverviewPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GalaxyWorkbenchOverviewPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.listMyWorkbenches.mockResolvedValue([]);
    mockedApi.getWorkbenchOverview.mockResolvedValue(OVERVIEW);
  });

  it("renders the owner role and the four overview numbers", async () => {
    renderPage();

    expect(await screen.findByText("我的待办")).toBeInTheDocument();
    // 角色标签来自 galaxyMemberRoleLabel，不是后端裸枚举 OWNER。
    expect(screen.getByText("创建者")).toBeInTheDocument();
    expect(screen.queryByText("OWNER")).not.toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("makes the pending-review numbers link to the governance queue", async () => {
    renderPage();

    const joinLink = await screen.findByRole("link", { name: /待审入群/ });
    expect(joinLink).toHaveAttribute("href", "/galaxies/xingyu-official/workbench/governance");
    expect(screen.getAllByRole("link", { name: /待审/ })).toHaveLength(2);
  });

  it("points at the pending queue when there is nothing assigned to me", async () => {
    renderPage();

    expect(
      await screen.findByText("没有指派给你的待办，但还有申请等待审核。"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去处理 3 项申请" })).toHaveAttribute(
      "href",
      "/galaxies/xingyu-official/workbench/governance",
    );
  });

  it("marks a pinned announcement", async () => {
    renderPage();

    expect(await screen.findByText("欢迎加入")).toBeInTheDocument();
    expect(screen.getByText("置顶")).toBeInTheDocument();
  });
});
