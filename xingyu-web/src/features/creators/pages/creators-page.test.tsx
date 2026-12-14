import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { authApi } from "@/api/auth/auth.api";
import { creatorsApi } from "@/api/creators/creators.api";
import type { CreatorPage, CreatorSummary } from "@/api/creators/creators.types";
import { clientSettingsApi } from "@/api/settings/client-settings.api";
import { socialApi } from "@/api/social/social.api";
import { usersApi } from "@/api/users/users.api";
import { AuthProvider } from "@/features/auth/auth.store";
import { CreatorsPage } from "./CreatorsPage";

/*
 * /creators —— 服务端聚合后的创作者广场（`GET /api/v1/creators`）。
 *
 * 2026-12-14：这一页从「客户端按话题扇出、前端合并」改成服务端聚合（分页、
 * 排序、关键词都进查询）。旧测试仍钉着扇出架构（`topicsApi.getTopicCreators`
 * + `usersApi.getUserWorks` 逐个拼装），全部空转。本文件按新契约重写，保留
 * 当年那些真正值得守的行为：
 *
 *  1. 只有列表请求是承重的：失败给错误态与「重新加载」，不假装空列表；
 *  2. 「社区还没有创作者」与「筛选把人都排除了」是两种空态，出口不同；
 *  3. 关注开关只在服务端给出明确关注态时出现；成功后才翻转，失败不翻；
 *  4. 关键词与话题都进查询参数（不是前端过滤）；
 *  5. 最新作品给出真实详情链接，没有作品时明确说明。
 */

vi.mock("@/api/creators/creators.api", () => ({
  creatorsApi: { list: vi.fn(), listTopics: vi.fn() },
}));

vi.mock("@/api/social/social.api", () => ({
  socialApi: { listMyFollowing: vi.fn() },
}));

vi.mock("@/api/settings/client-settings.api", () => ({
  clientSettingsApi: { get: vi.fn(), update: vi.fn(), updateAvatar: vi.fn() },
}));

vi.mock("@/api/users/users.api", () => ({
  usersApi: { followUser: vi.fn(), unfollowUser: vi.fn() },
}));

vi.mock("@/api/auth/auth.api", () => ({
  authApi: { getMe: vi.fn(), login: vi.fn(), logout: vi.fn() },
}));

const mockedCreators = vi.mocked(creatorsApi);
const mockedSocial = vi.mocked(socialApi);
const mockedSettings = vi.mocked(clientSettingsApi);
const mockedUsers = vi.mocked(usersApi);
const mockedAuth = vi.mocked(authApi);

function creator(username: string, overrides: Partial<CreatorSummary> = {}): CreatorSummary {
  return {
    username,
    displayName: `${username} 的名字`,
    avatar: null,
    bio: null,
    followerCount: 12,
    articleCount: 5,
    seriesCount: 2,
    following: false,
    owner: false,
    topics: ["星语"],
    latestWork: { id: "w1", title: "第一篇", type: "ARTICLE" },
    lastActiveAt: "2026-12-10T10:00:00Z",
    ...overrides,
  };
}

function page(...items: CreatorSummary[]): CreatorPage {
  return { items, nextCursor: null, total: items.length };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <CreatorsPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

/** 登录态：AuthProvider 读到 token 才会去取 /me，关注路径依赖 isAuthenticated。 */
function signIn() {
  window.localStorage.setItem("xingyu-satoken", "verify-token");
  mockedAuth.getMe.mockResolvedValue({
    email: "me@example.com",
    emailVerified: true,
    username: "me_user",
  } as Awaited<ReturnType<typeof authApi.getMe>>);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mockedCreators.list.mockResolvedValue(page(creator("alice")));
  mockedCreators.listTopics.mockResolvedValue([
    { slug: "xingyu", name: "星语", creatorCount: 3, articleCount: 8 },
    { slug: "design", name: "设计", creatorCount: 1, articleCount: 2 },
  ]);
  mockedSocial.listMyFollowing.mockResolvedValue([]);
  mockedSettings.get.mockResolvedValue(
    {} as Awaited<ReturnType<typeof clientSettingsApi.get>>,
  );
  mockedSettings.update.mockResolvedValue(
    {} as Awaited<ReturnType<typeof clientSettingsApi.update>>,
  );
});

describe("CreatorsPage — 列表加载与失败", () => {
  it("列表未返回时显示加载态", () => {
    mockedCreators.list.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByTestId("page-state-loading")).toBeInTheDocument();
  });

  it("按聚合接口返回渲染创作者卡（名字 / 计数 / 最新作品链接）", async () => {
    renderPage();

    const list = await screen.findByLabelText("创作者列表");
    expect(within(list).getByText("alice 的名字")).toBeInTheDocument();
    expect(within(list).getByText("@alice")).toBeInTheDocument();
    expect(within(list).getByText("5")).toBeInTheDocument();

    const work = within(list).getByRole("link", { name: /第一篇/ });
    expect(work).toHaveAttribute("href", "/articles/w1");
    expect(mockedCreators.list).toHaveBeenCalledWith(
      expect.objectContaining({ sort: expect.any(String), limit: expect.any(Number) }),
    );
  });

  it("没有作品时明确说明，而不是留空", async () => {
    mockedCreators.list.mockResolvedValue(
      page(creator("bob", { latestWork: null }), creator("carol", { latestWork: null })),
    );

    renderPage();

    await screen.findByLabelText("创作者列表");
    expect(screen.getByTestId("creator-no-work-bob")).toHaveTextContent("暂无公开作品");
  });

  it("列表失败给错误态与重新加载，不伪装成空列表", async () => {
    mockedCreators.list.mockRejectedValueOnce(new Error("boom"));

    renderPage();

    expect(await screen.findByText("创作者列表加载失败")).toBeInTheDocument();
    expect(screen.queryByText("暂无创作者")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
    await screen.findByLabelText("创作者列表");
    /* 重试要真的再发一次列表请求（不是只把错误态藏起来）。 */
    expect(mockedCreators.list.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("社区没有创作者与筛选无结果是两种空态", async () => {
    mockedCreators.list.mockResolvedValue(page());

    renderPage();

    expect(await screen.findByText("暂无创作者")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "重置筛选" })).not.toBeInTheDocument();
  });
});

describe("CreatorsPage — 关注开关", () => {
  it("关注态未知时不渲染开关（错误的方向比没有开关更糟）", async () => {
    mockedCreators.list.mockResolvedValue(page(creator("alice", { following: null })));

    renderPage();

    await screen.findByLabelText("创作者列表");
    expect(screen.queryByRole("button", { name: "关注" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "已关注" })).not.toBeInTheDocument();
  });

  it("请求成功后才翻成已关注", async () => {
    signIn();
    let resolveFollow: (() => void) | undefined;
    mockedUsers.followUser.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveFollow = resolve;
      }),
    );

    renderPage();

    const toggle = await screen.findByRole("button", { name: "关注" });
    fireEvent.click(toggle);

    expect(mockedUsers.followUser).toHaveBeenCalledWith("alice");
    expect(screen.getByRole("button", { name: "关注" })).toBeInTheDocument();

    resolveFollow?.();
    expect(await screen.findByRole("button", { name: "已关注" })).toBeInTheDocument();
  });

  it("关注失败保持原状并提示", async () => {
    signIn();
    mockedUsers.followUser.mockRejectedValue(new Error("boom"));

    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "关注" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("关注操作未完成");
    expect(screen.getByRole("button", { name: "关注" })).toBeInTheDocument();
  });

  it("已关注时点击走取关", async () => {
    signIn();
    mockedCreators.list.mockResolvedValue(page(creator("alice", { following: true })));
    mockedUsers.unfollowUser.mockResolvedValue(undefined);

    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "已关注" }));

    await waitFor(() => expect(mockedUsers.unfollowUser).toHaveBeenCalledWith("alice"));
    expect(await screen.findByRole("button", { name: "关注" })).toBeInTheDocument();
  });
});

describe("CreatorsPage — 话题与关键词都进查询", () => {
  it("点话题 Tab 后按话题重新请求", async () => {
    renderPage();

    const tabs = await screen.findByRole("tablist", { name: "创作者话题筛选" });
    await userEvent.click(within(tabs).getByRole("tab", { name: /设计/ }));

    await waitFor(() =>
      expect(mockedCreators.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ topic: "design" }),
      ),
    );
  });

  it("关键词经过防抖后作为 q 发起请求", async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText("搜索创作者"), { target: { value: "  star  " } });

    await waitFor(
      () =>
        expect(mockedCreators.list).toHaveBeenLastCalledWith(
          expect.objectContaining({ q: "star" }),
        ),
      { timeout: 2000 },
    );
  });

  it("筛选无结果时给出重置出口", async () => {
    mockedCreators.list.mockResolvedValueOnce(page(creator("alice")));
    mockedCreators.list.mockResolvedValue(page());

    renderPage();
    await screen.findByLabelText("创作者列表");

    fireEvent.change(screen.getByLabelText("搜索创作者"), { target: { value: "nobody" } });

    expect(await screen.findByText("没有匹配的创作者")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重置筛选" }));

    await waitFor(() =>
      expect(mockedCreators.list).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ q: expect.any(String) }),
      ),
    );
  });

  it("已登录时采用服务端固定话题，而不是覆盖它", async () => {
    signIn();
    mockedSettings.get.mockResolvedValue({
      "xingyu.creators.pinnedTopics": ["设计"],
    });

    renderPage();

    await waitFor(() => expect(mockedSettings.get).toHaveBeenCalled());
    /* 服务端已有值时只读不写回。 */
    expect(mockedSettings.update).not.toHaveBeenCalled();
  });
});
