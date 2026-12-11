import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@/api/client";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import { GalaxyListPage } from "./pages/GalaxyListPage";

const authState = { isAuthenticated: false };

vi.mock("@/api/galaxies/galaxies.api", () => ({
  galaxiesApi: {
    list: vi.fn(),
    getBySlug: vi.fn(),
    listMembers: vi.fn(),
    listContent: vi.fn(),
    listMine: vi.fn(),
    listMyPendingInvites: vi.fn(),
    acceptInvite: vi.fn(),
    declineInvite: vi.fn(),
    getCreationEligibility: vi.fn(),
    listMyCreationApplications: vi.fn(),
    submitCreationApplication: vi.fn(),
    join: vi.fn(),
    apply: vi.fn(),
  },
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: () => authState,
}));

const mocked = vi.mocked(galaxiesApi);

const GALAXIES = [
  {
    id: "g-1",
    slug: "xingyu-official",
    name: "星语",
    official: true,
    memberCount: 12,
    joinMode: "OPEN",
  },
  {
    id: "g-2",
    slug: "dev-log",
    name: "开发日志",
    official: false,
    memberCount: 3,
    joinMode: "OPEN",
  },
];

function renderList() {
  return render(
    <MemoryRouter initialEntries={["/galaxies"]}>
      <GalaxyListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authState.isAuthenticated = false;
  mocked.list.mockResolvedValue(GALAXIES);
  mocked.listMine.mockResolvedValue([]);
  mocked.listMyPendingInvites.mockResolvedValue([]);
});

describe("GalaxyListPage", () => {
  it("does not request or show my galaxies for a guest", async () => {
    renderList();

    expect(await screen.findByRole("heading", { name: "官方星系" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "我的星系" })).not.toBeInTheDocument();
    expect(mocked.listMine).not.toHaveBeenCalled();
  });

  it("keeps my-galaxy shortcuts on the mine tab only, not duplicated on explore", async () => {
    authState.isAuthenticated = true;
    mocked.listMine.mockResolvedValue([GALAXIES[1]]);
    renderList();

    /* 探索页不再复述「我的星系」条（2026-12-08 行简化）。 */
    expect(await screen.findByRole("heading", { name: "官方星系" })).toBeInTheDocument();
    expect(screen.queryByLabelText("我的星系")).not.toBeInTheDocument();

    /* 快捷 chips 与「查看全部」住在「我的星系」页签里。 */
    await userEvent.setup().click(screen.getByRole("tab", { name: "我的星系" }));
    /* PageSection 是 aria-labelledby 命名，用标题行定位它所在的 section。 */
    const mine = (await screen.findByRole("heading", { name: "我的星系" })).closest("section")!;
    expect(within(mine).getByRole("link", { name: /开发日志/ })).toHaveAttribute(
      "href",
      "/galaxies/dev-log",
    );
    expect(within(mine).getByRole("link", { name: "查看全部 →" })).toHaveAttribute(
      "href",
      "/me/galaxies",
    );
  });

  it("drops the marketing banner once the visitor is signed in", async () => {
    authState.isAuthenticated = true;
    renderList();
    expect(await screen.findByRole("heading", { name: "星系" })).toBeInTheDocument();
    expect(screen.queryByText("GALAXIES")).not.toBeInTheDocument();
    expect(document.querySelector("[data-compact='true']")).toBeNull();
  });

  it("keeps search and tabs in one tool cluster above the catalog", async () => {
    renderList();
    const tools = await screen.findByTestId("galaxy-plaza-tools");
    expect(within(tools).getByLabelText("搜索星系")).toBeInTheDocument();
    expect(within(tools).getByRole("tab", { name: "探索星系" })).toBeInTheDocument();
    expect(screen.getByTestId("galaxy-plaza-catalog").className).toContain("gap-[var(--density-section-gap)]");
  });

  it("uses a light inline state when my galaxies is empty", async () => {
    authState.isAuthenticated = true;
    renderList();
    await userEvent.setup().click(await screen.findByRole("tab", { name: "我的星系" }));

    expect(await screen.findByText(/你还没有加入星系/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "还没有加入任何星系" })).not.toBeInTheDocument();
  });

  it("keeps public galaxies visible when my galaxies fails", async () => {
    authState.isAuthenticated = true;
    mocked.listMine.mockRejectedValue(new Error("mine unavailable"));
    renderList();

    expect(await screen.findByRole("heading", { name: "官方星系" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "探索星系" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("tab", { name: "我的星系" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("暂时无法读取你加入的星系");
  });

  it("separates official galaxies from explorable community galaxies", async () => {
    renderList();

    const official = (await screen.findByRole("heading", { name: "官方星系" })).closest("section");
    const explore = screen.getByRole("heading", { name: "探索星系" }).closest("section");
    expect(official).not.toBeNull();
    expect(explore).not.toBeNull();
    expect(within(official!).getByRole("link", { name: /星语/ })).toBeInTheDocument();
    expect(within(official!).queryByRole("link", { name: /开发日志/ })).not.toBeInTheDocument();
    expect(within(explore!).getByRole("link", { name: /开发日志/ })).toBeInTheDocument();
    expect(within(explore!).queryByRole("link", { name: /星语/ })).not.toBeInTheDocument();
  });

  it("links every galaxy by slug, not id", async () => {
    renderList();

    expect(await screen.findByRole("link", { name: /星语/ })).toHaveAttribute(
      "href",
      "/galaxies/xingyu-official",
    );
    expect(screen.getByRole("link", { name: /开发日志/ })).toHaveAttribute(
      "href",
      "/galaxies/dev-log",
    );
  });

  it("renders a single official galaxy as a normal grid tile, not a featured banner", async () => {
    mocked.list.mockResolvedValue([GALAXIES[0]]);
    renderList();

    const official = (await screen.findByRole("heading", { name: "官方星系" })).closest("section")!;
    expect(official).not.toBeNull();
    /* 官方星系使用 2 列网格，身份走徽章。 */
    expect(official.querySelector("ul")?.className).toContain("lg:grid-cols-2");
    expect(within(official).getByTestId("galaxy-visual")).toHaveAttribute(
      "data-galaxy-visual-variant",
      "official",
    );
  });

  it("keeps the explore section as an empty state when no community galaxy exists", async () => {
    mocked.list.mockResolvedValue([GALAXIES[0]]);
    renderList();

    expect(await screen.findByRole("heading", { name: "官方星系" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "探索星系" })).toBeInTheDocument();
    expect(screen.getByText(/还没有社区星系/)).toBeInTheDocument();
  });

  it("filters client-side by name without another public request", async () => {
    renderList();
    const input = await screen.findByLabelText("搜索星系");
    await userEvent.setup().type(input, "开发");

    expect(screen.queryByRole("link", { name: /星语/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /开发日志/ })).toBeInTheDocument();
    expect(mocked.list).toHaveBeenCalledTimes(1);
  });

  it("filters by slug and switches to a unified search mode", async () => {
    authState.isAuthenticated = true;
    mocked.listMine.mockResolvedValue([GALAXIES[1]]);
    renderList();
    const input = await screen.findByLabelText("搜索星系");
    await userEvent.setup().type(input, "xingyu-official");

    expect(screen.getByRole("heading", { name: "搜索结果" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /星语/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "我的星系" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "官方星系" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "探索星系" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "如何开始？" })).not.toBeInTheDocument();
  });

  it("restores the home sections after clearing search", async () => {
    renderList();
    const input = await screen.findByLabelText("搜索星系");
    const user = userEvent.setup();
    await user.type(input, "开发");
    await user.clear(input);

    expect(screen.getByRole("heading", { name: "官方星系" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "探索星系" })).toBeInTheDocument();
  });

  it("shows a compact no-match state", async () => {
    renderList();
    const input = await screen.findByLabelText("搜索星系");
    await userEvent.setup().type(input, "zzz");

    expect(screen.getByText("没有匹配的星系")).toBeInTheDocument();
  });

  it("shows the empty state when no public galaxy exists", async () => {
    mocked.list.mockResolvedValue([]);
    renderList();

    expect(await screen.findByText(/还没有星系/)).toBeInTheDocument();
  });

  it("shows the public error state when the request fails", async () => {
    mocked.list.mockRejectedValue(
      new ApiError({ type: "about:blank", title: "t", status: 500, detail: "d", code: "UNKNOWN" }),
    );
    renderList();

    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();
  });

  it("does not expose invented galaxy metadata or join actions", async () => {
    renderList();

    expect(await screen.findByRole("heading", { name: "官方星系" })).toBeInTheDocument();
    expect(screen.queryByText(/活跃成员|今日新增|推荐理由|内容数/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /加入/ })).not.toBeInTheDocument();
  });

  it("uses a live cover and marks apply-only galaxies without a join button", async () => {
    mocked.list.mockResolvedValue([
      GALAXIES[0],
      {
        ...GALAXIES[1],
        name: "申请社",
        coverUrl: "https://cdn.example/cover.jpg",
        joinMode: "APPROVAL",
      },
    ]);
    renderList();

    const explore = (await screen.findByRole("heading", { name: "探索星系" })).closest("section");
    expect(explore).not.toBeNull();
    const cover = within(explore!).getByRole("presentation", { hidden: true });
    expect(cover).toHaveAttribute("src", "https://cdn.example/cover.jpg");
    expect(within(explore!).getByText("需申请")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /加入|申请/ })).not.toBeInTheDocument();

    fireEvent.error(cover);
    expect(within(explore!).getByTestId("galaxy-visual")).toBeInTheDocument();
    expect(within(explore!).queryByRole("presentation", { hidden: true })).not.toBeInTheDocument();
  });
});
