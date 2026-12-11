import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@/api/client";
import { authApi } from "@/api/auth/auth.api";
import { topicsApi } from "@/api/topics/topics.api";
import type { TopicCreatorSummary, TopicSummary } from "@/api/topics/topics.types";
import { usersApi } from "@/api/users/users.api";
import { AuthProvider } from "@/features/auth/auth.store";
import { clientSettingsApi } from "@/api/settings/client-settings.api";
import { CreatorsPage } from "./CreatorsPage";

/*
 * /creators (Phase 2K-1) — a pure front-end aggregation page.
 *
 * The behaviours worth pinning, in rough order of risk:
 *  1. the fan-out covers the published topic list;
 *  2. a per-topic or per-profile failure must DEGRADE, not fail the page —
 *     only GET /topics is load-bearing;
 *  3. follow state flips ONLY after the request succeeds (Legacy flipped first
 *     and left it flipped on failure);
 *  4. the follow button is absent when `following` is unknown — a wrong toggle
 *     is worse than no toggle.
 */

vi.mock("@/api/topics/topics.api", () => ({
  topicsApi: { getTopics: vi.fn(), getTopicCreators: vi.fn() },
}));

vi.mock("@/api/users/users.api", () => ({
  usersApi: {
    getProfile: vi.fn(),
    getUserWorks: vi.fn(),
    followUser: vi.fn(),
    unfollowUser: vi.fn(),
  },
}));

vi.mock("@/api/settings/client-settings.api", () => ({
  clientSettingsApi: { get: vi.fn(), update: vi.fn(), updateAvatar: vi.fn() },
}));

vi.mock("@/api/auth/auth.api", () => ({
  authApi: { getMe: vi.fn(), login: vi.fn(), logout: vi.fn() },
}));

const mockedTopics = vi.mocked(topicsApi);
const mockedUsers = vi.mocked(usersApi);
const mockedSettings = vi.mocked(clientSettingsApi);
const mockedAuth = vi.mocked(authApi);

function topic(id: string, name: string): TopicSummary {
  return { id, name, slug: name.toLowerCase() };
}

function creatorRow(username: string, contentCount = 1): TopicCreatorSummary {
  return { username, displayName: `${username} 的名字`, contentCount };
}

function profile(username: string, following?: boolean) {
  return {
    username,
    displayName: `${username} 档案名`,
    avatar: null,
    following,
    articleCount: 5,
    seriesCount: 2,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      {/* 固定专题的同步要读 `useAuth()`，没有 Provider 会直接抛错。未登录时
          AuthProvider 不发任何请求（本地没有 token 就直接落到 unauthenticated）。 */}
      <AuthProvider>
        <CreatorsPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

/*
 * 2026-12-07：筛选从主列横滚条搬到右轨入口。所有"选某个专题"的操作统一走
 * 「点入口 → 面板里点名字 → 面板关闭」，测试只关心筛选结果，不关心控件长什么样。
 */
async function pickTopic(name: string) {
  // 话题直接铺在右轨列表里，点名字即筛 —— 没有中间弹窗了。
  await userEvent.click(await screen.findByRole("button", { name }));
}

/** Wire the happy path: every topic returns one creator, profiles resolve. */
function wireHappyPath() {
  mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语")]);
  mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
  mockedUsers.getProfile.mockResolvedValue(profile("alice", false));
  mockedUsers.getUserWorks.mockResolvedValue({
    username: "alice",
    spaceSlug: "alice",
    owner: false,
    categories: [],
    works: [{ id: "w1", title: "第一篇" }],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // 固定专题存在 localStorage 里，不清掉会串到下一个用例（行上只剩固定的那几个）。
  window.localStorage.clear();
});

describe("CreatorsPage — loading and failure", () => {
  it("shows loading while GET /topics is in flight", () => {
    mockedTopics.getTopics.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByTestId("page-state-loading")).toBeInTheDocument();
  });

  it("fails the page when GET /topics fails — there is nothing to aggregate from", async () => {
    mockedTopics.getTopics.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "",
        status: 500,
        detail: "",
        code: "INTERNAL_ERROR",
      }),
    );
    renderPage();
    const heading = screen.getByRole("heading", { name: "探索创作者", level: 1 });
    const nav = screen.getByRole("navigation", { name: "发现" });
    expect(heading.closest(".max-w-\\[1200px\\]")).toContainElement(nav);
    expect(nav.parentElement?.className).not.toContain("pt-8");
    expect(nav.closest("[class*='grid-cols']")).toBeNull();
    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();
    expect(screen.queryByLabelText("创作者列表")).not.toBeInTheDocument();
  });

  it("shows an empty state when the community has no topics", async () => {
    mockedTopics.getTopics.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByTestId("page-state-empty")).toBeInTheDocument();
    expect(screen.getByText("暂无专题")).toBeInTheDocument();
  });
});

describe("CreatorsPage — fan-out boundaries", () => {
  it("queries every published topic returned by the API", async () => {
    const topics = Array.from({ length: 13 }, (_, i) => topic(`t${i}`, `专题${i}`));
    mockedTopics.getTopics.mockResolvedValue(topics);
    mockedTopics.getTopicCreators.mockResolvedValue([]);
    renderPage();
    await waitFor(() => expect(mockedTopics.getTopicCreators).toHaveBeenCalledTimes(topics.length));
  });

  it("degrades a single failing topic to an empty list instead of failing the page", async () => {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语"), topic("t2", "写作")]);
    mockedTopics.getTopicCreators
      .mockRejectedValueOnce(
        new ApiError({
          type: "about:blank",
          title: "",
          status: 500,
          detail: "",
          code: "INTERNAL_ERROR",
        }),
      )
      .mockResolvedValueOnce([creatorRow("bob")]);
    mockedUsers.getProfile.mockResolvedValue(profile("bob", false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "bob",
      spaceSlug: "bob",
      owner: false,
      categories: [],
      works: [],
    });
    renderPage();

    expect(await screen.findByLabelText("创作者列表")).toBeInTheDocument();
    const list = screen.getByLabelText("创作者列表");
    expect(within(list).getByText("bob 档案名")).toBeInTheDocument();
    expect(screen.queryByTestId("page-state-error")).not.toBeInTheDocument();
  });

  it("still renders the card when the decorative profile fetch fails", async () => {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语")]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "",
        status: 500,
        detail: "",
        code: "INTERNAL_ERROR",
      }),
    );
    mockedUsers.getUserWorks.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "",
        status: 500,
        detail: "",
        code: "INTERNAL_ERROR",
      }),
    );
    renderPage();

    const list = await screen.findByLabelText("创作者列表");
    // Falls back to the summary displayName and shows the explicit no-work note.
    expect(within(list).getByText("alice 的名字")).toBeInTheDocument();
    expect(screen.getByTestId("creator-no-work-alice")).toBeInTheDocument();
  });
});

describe("CreatorsPage — card content", () => {
  it("renders the merged card with display name, topic and work count", async () => {
    wireHappyPath();
    renderPage();

    const list = await screen.findByLabelText("创作者列表");
    expect(within(list).getByText("alice 档案名")).toBeInTheDocument();
    expect(within(list).getByText("星语")).toBeInTheDocument();
    expect(within(list).getByText("5")).toBeInTheDocument();
    expect(within(list).getByText("2")).toBeInTheDocument();
    expect(within(list).getByText("第一篇")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "查看主页" })).toHaveAttribute(
      "href",
      "/u/alice",
    );
  });

  it("links the latest work to its article page", async () => {
    wireHappyPath();
    renderPage();
    const list = await screen.findByLabelText("创作者列表");
    expect(within(list).getByRole("link", { name: /第一篇/ })).toHaveAttribute(
      "href",
      "/articles/w1",
    );
  });

  it("shows an explicit note when the creator has no public work", async () => {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语")]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockResolvedValue(profile("alice", false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    renderPage();

    expect(await screen.findByTestId("creator-no-work-alice")).toBeInTheDocument();
  });

  it("states that the filter is scoped to the published topics, not the whole site", async () => {
    // 搜索是纯客户端的：限定写在 placeholder 里（2026-12-07 右轨说明块已删，
    // 操作文案统一走指南）。不能让读者以为这是全站搜索。
    wireHappyPath();
    renderPage();
    expect(await screen.findByLabelText("搜索作者")).toHaveAttribute(
      "placeholder",
      "在本页收录的作者中搜索",
    );
  });
});

describe("CreatorsPage — follow control", () => {
  it("does NOT render a follow button when `following` is unknown", async () => {
    // profile resolves but without a `following` field.
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语")]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockResolvedValue({ username: "alice", displayName: "alice 档案名" });
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    renderPage();

    await screen.findByLabelText("创作者列表");
    expect(screen.queryByRole("button", { name: "关注" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "已关注" })).not.toBeInTheDocument();
  });

  it("flips to 已关注 only AFTER the follow request resolves", async () => {
    wireHappyPath();
    let resolveFollow: (() => void) | undefined;
    mockedUsers.followUser.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveFollow = resolve;
      }),
    );
    renderPage();

    const button = await screen.findByRole("button", { name: "关注" });
    fireEvent.click(button);

    // Still says 关注 while in flight — the server has not confirmed anything.
    await waitFor(() => expect(mockedUsers.followUser).toHaveBeenCalledWith("alice"));
    expect(screen.getByRole("button", { name: "关注" })).toBeInTheDocument();

    resolveFollow?.();
    expect(await screen.findByRole("button", { name: "已关注" })).toBeInTheDocument();
  });

  it("keeps the previous state and surfaces an error when follow fails", async () => {
    // Legacy flipped the button optimistically and left it flipped on failure.
    wireHappyPath();
    mockedUsers.followUser.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "",
        status: 401,
        detail: "",
        code: "AUTH_REQUIRED",
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "关注" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("关注操作未完成");
    // Crucially NOT flipped.
    expect(screen.getByRole("button", { name: "关注" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "已关注" })).not.toBeInTheDocument();
  });

  it("calls unfollowUser when the creator is already followed", async () => {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语")]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockResolvedValue(profile("alice", true));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    mockedUsers.unfollowUser.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "已关注" }));

    await waitFor(() => expect(mockedUsers.unfollowUser).toHaveBeenCalledWith("alice"));
    expect(mockedUsers.followUser).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "关注" })).toBeInTheDocument();
  });

  it("clears a previous follow error on the next attempt", async () => {
    wireHappyPath();
    mockedUsers.followUser
      .mockRejectedValueOnce(
        new ApiError({
          type: "about:blank",
          title: "",
          status: 401,
          detail: "",
          code: "AUTH_REQUIRED",
        }),
      )
      .mockResolvedValueOnce(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "关注" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "关注" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});

describe("CreatorsPage — the two empty states are not the same", () => {
  /*
   * Verified against the live backend 2026-09-27: `listCreators` reads from
   * `article_topic` joined to PUBLISHED articles, and the published topics
   * returned []. So "no creators at all" is the state real data hits today —
   * it must NOT be described as a filter problem.
   */
  it("explains that the topics have no published content when NOTHING was found", async () => {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语")]);
    mockedTopics.getTopicCreators.mockResolvedValue([]);
    renderPage();

    const empty = await screen.findByTestId("page-state-empty");
    expect(within(empty).getByText("暂无可推荐的作者")).toBeInTheDocument();
    expect(empty).toHaveTextContent("还没有已发布的内容");
    // Not the filter message.
    expect(empty).not.toHaveTextContent("调整专题或关键词后再试");
  });

  it("blames the filter when creators exist but the keyword excluded them", async () => {
    wireHappyPath();
    renderPage();
    await screen.findByLabelText("创作者列表");

    fireEvent.change(screen.getByLabelText("搜索作者"), { target: { value: "zzz" } });

    const empty = screen.getByTestId("page-state-empty");
    expect(within(empty).getByText("暂无匹配作者")).toBeInTheDocument();
    expect(empty).toHaveTextContent("调整专题或关键词后再试");
    expect(empty).not.toHaveTextContent("还没有已发布的内容");
  });

  it("blames the filter when a topic chip excludes the only creator", async () => {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语"), topic("t2", "写作")]);
    mockedTopics.getTopicCreators.mockImplementation(async (slug: string) =>
      slug === "星语" ? [creatorRow("alice")] : [],
    );
    mockedUsers.getProfile.mockResolvedValue(profile("alice", false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    renderPage();
    await screen.findByLabelText("创作者列表");

    await pickTopic("写作");

    const empty = screen.getByTestId("page-state-empty");
    expect(within(empty).getByText("暂无匹配作者")).toBeInTheDocument();
  });
});

describe("CreatorsPage — topic filter and search", () => {
  function wireTwoTopics() {
    mockedTopics.getTopics.mockResolvedValue([topic("t1", "星语"), topic("t2", "写作")]);
    mockedTopics.getTopicCreators.mockImplementation(async (slug: string) =>
      slug === "星语" ? [creatorRow("alice")] : [creatorRow("bob")],
    );
    mockedUsers.getProfile.mockImplementation(async (username: string) => profile(username, false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "x",
      spaceSlug: "x",
      owner: false,
      categories: [],
      works: [],
    });
  }

  it("keeps the right rail sticky under the discover tabs", async () => {
    wireTwoTopics();
    renderPage();
    await screen.findByLabelText("创作者列表");

    /*
     * 2026-12-07：筛选条整条搬进右轨，主列顶部不再有横滚条。右轨仍贴在分类 Tab
     * 下沿（搜索框 + 专题入口 + 作者榜一起滚），避免钻进 Tab 底下。
     */
    const rail = screen.getByRole("complementary", { name: "筛选与作者榜" });
    expect(rail.className).toContain("top-[calc(var(--shell-header-height)+var(--discover-tabs-height,2.6875rem))]");
    expect(screen.getByTestId("creators-scope-trigger")).toBeInTheDocument();
  });

  it("filters by topic chip", async () => {
    wireTwoTopics();
    renderPage();
    await screen.findByLabelText("创作者列表");

    await pickTopic("写作");

    const list = screen.getByLabelText("创作者列表");
    expect(within(list).getByText("bob 档案名")).toBeInTheDocument();
    expect(within(list).queryByText("alice 档案名")).not.toBeInTheDocument();
  });

  it("returns to the full list via the 全部专题 entry in the scope panel", async () => {
    wireTwoTopics();
    renderPage();
    await screen.findByLabelText("创作者列表");

    await pickTopic("写作");
    // 复位：点右轨话题列表顶部的「全部专题」行。
    await userEvent.click(screen.getByTestId("creators-scope-trigger"));

    const list = screen.getByLabelText("创作者列表");
    expect(within(list).getByText("alice 档案名")).toBeInTheDocument();
    expect(within(list).getByText("bob 档案名")).toBeInTheDocument();
  });

  it("filters by keyword and shows the empty state when nothing matches", async () => {
    wireTwoTopics();
    renderPage();
    await screen.findByLabelText("创作者列表");

    fireEvent.change(screen.getByLabelText("搜索作者"), { target: { value: "zzz" } });

    expect(screen.getByTestId("page-state-empty")).toBeInTheDocument();
    expect(screen.queryByLabelText("创作者列表")).not.toBeInTheDocument();
  });

  /*
   * 2026-12-02：专题这一排的契约变了三次，现在的规则是「**默认全展示，到顶才收口**」：
   *   - 专题数 ≤ 18（两行容量）→ 全部铺开，不藏任何一个；
   *   - 超过 18 → 行上留 18 个，其余进范围面板，功能一个不少；
   *   - 星友点亮 ★ → 上排只显示固定的那几个（「自己收口」的那条路）。
   * 三条都要守住，否则不是「太挤」就是「藏了东西」。
   *
   * 再往后：「全部」和「更多」合并成一个**范围选择器**（行首，显示当前范围 +
   * 打开面板）。行上不再有独立的「全部」chip —— 面板里的「全部专题」项负责复位，
   * 旁边另有 ✕ 一点就回全部。
   */
  /*
   * 第三版筛选条（2026-12-02 晚）：搜索上移成独立一行，专题改单行横向滚动。
   * 契约跟着变了两次，现在的规则是「**全量在场，横滚兜住增长**」：
   *   - 行上不再有 18 个上限：有多少专题就滚多少，行高永远是 1；
   *   - 「更多 N」这个数字只存在于固定模式（行上只显示固定的那几个时）；
   *   - 面板仍是全量入口：全部专题（复位）+ ★ 固定 + 分组（收录中/暂无内容）。
   */
  it("lists every topic in the panel — growth never truncates the list", async () => {
    const topics = Array.from({ length: 25 }, (_, i) => topic(`t${i}`, `专题${i}`));
    mockedTopics.getTopics.mockResolvedValue(topics);
    mockedTopics.getTopicCreators.mockResolvedValue([]);
    renderPage();

    await waitFor(() => expect(mockedTopics.getTopicCreators).toHaveBeenCalled());
    // 入口显示的是「全部专题」+ 总数（25 个专题都在面板里，不截断）。
    const scope = screen.getByTestId("creators-scope-trigger");
    expect(scope).toHaveTextContent("全部专题");
    expect(scope).toHaveTextContent(/25/);
    await userEvent.click(scope);
    expect(await screen.findByRole("button", { name: "专题24" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "专题0" })).toBeInTheDocument();
  });

  it("shows pinned topics among the panel entries with a star", async () => {
    const topics = Array.from({ length: 25 }, (_, i) => topic(`t${i}`, `专题${i}`));
    mockedTopics.getTopics.mockResolvedValue(topics);
    mockedTopics.getTopicCreators.mockResolvedValue([]);
    window.localStorage.setItem(
      "xingyu.creators.pinnedTopics",
      JSON.stringify(["专题0", "专题3"]),
    );
    renderPage();

    await waitFor(() => expect(mockedTopics.getTopicCreators).toHaveBeenCalled());
    // 固定项在面板里带「取消固定」星标（新契约：不再有"行上只显示固定的"）。
    const scope = screen.getByTestId("creators-scope-trigger");
    expect(scope).toHaveTextContent(/25/);
    await userEvent.click(scope);
    expect(await screen.findByRole("button", { name: "取消固定 专题0" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "取消固定 专题3" })).toBeInTheDocument();
    // 未固定的专题仍在面板里，可随时选。
    expect(screen.getByRole("button", { name: "专题24" })).toBeInTheDocument();
  });

  it("marks the picked topic as pressed in the rail list", async () => {
    // 新契约：话题直接铺在右轨，点中的那行 aria-pressed=true ——
    // "当前筛的是哪个"就在列表里，不需要弹窗或入口按钮。
    const topics = Array.from({ length: 25 }, (_, i) => topic(`t${i}`, `专题${i}`));
    mockedTopics.getTopics.mockResolvedValue(topics);
    mockedTopics.getTopicCreators.mockResolvedValue([]);
    renderPage();

    await waitFor(() => expect(mockedTopics.getTopicCreators).toHaveBeenCalled());
    await pickTopic("专题10");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "专题10" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
  });

  it("lists every backend topic in the right rail, with its contentCount", async () => {
    // 2026-12-07：话题直接铺在右轨，数字用后端 contentCount —— 数据库算好的，
    // 不在前端 fan-out 之后自己数作者，也不再分「收录中 / 暂无内容」两组。
    mockedTopics.getTopics.mockResolvedValue([
      { id: "t1", name: "城市散步", slug: "walk", contentCount: 7 },
      { id: "t2", name: "阅读", slug: "reading", contentCount: 10 },
      { id: "t3", name: "AI", slug: "ai", contentCount: 0 },
    ]);
    mockedTopics.getTopicCreators.mockResolvedValue([]);
    renderPage();

    const list = await screen.findByTestId("creators-topic-list");
    const rows: Array<[string, number]> = [["城市散步", 7], ["阅读", 10], ["AI", 0]];
    for (const [name, count] of rows) {
      const row = within(list).getByRole("button", { name }).closest("li")!;
      expect(row).toHaveTextContent(String(count));
    }
  });

  it("shows the selection on the entry and resets via 全部专题", async () => {
    mockedTopics.getTopics.mockResolvedValue([
      topic("t1", "星语"),
      topic("t2", "写作"),
      topic("t3", "技术"),
    ]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockResolvedValue(profile("alice", false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    renderPage();
    await screen.findByLabelText("创作者列表");

    // 筛了「技术」：右轨列表里那行 aria-pressed=true。
    await pickTopic("技术");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "技术" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );

    // 复位：点列表顶部的「全部专题」行。
    await userEvent.click(screen.getByTestId("creators-scope-trigger"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "技术" })).toHaveAttribute(
        "aria-pressed",
        "false",
      ),
    );
  });

  it("writes a pinned topic to localStorage so it survives a refresh", async () => {
    mockedTopics.getTopics.mockResolvedValue([
      topic("t1", "星语"),
      topic("t2", "写作"),
      topic("t3", "技术"),
    ]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockResolvedValue(profile("alice", false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    renderPage();
    await screen.findByLabelText("创作者列表");

    await userEvent.click(screen.getByTestId("creators-scope-trigger"));
    await userEvent.click(screen.getByRole("button", { name: "固定 技术" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "取消固定 技术" })).toBeInTheDocument(),
    );
    // 固定项写进 localStorage，刷新后仍在。
    expect(window.localStorage.getItem("xingyu.creators.pinnedTopics")).toContain("技术");
  });
});

/*
 * 跨设备同步（2026-12-02）——「换手机不同步」的回归测试。
 *
 * 服务端用 `community_profile.settings_json.pinnedTopics` 落盘，端点
 * GET/PUT /me/client-settings（后端已有，无需新表/新端点）。这里的四条覆盖
 * 的是 effect 的全部分支：
 *   1. 服务端有值 → 覆盖本机（这就是「换手机」拿到另一台设备的固定）；
 *   2. 服务端是空数组 → 也覆盖，不能把本机旧值推回去（在 B 设备清空过）；
 *   3. 服务端没有这个 key → 把游客期本机固定的推上去（注册/登录不白丢）；
 *   4. 登录后点星 → PUT 带服务端值为准的新数组。
 *
 * 用真实 AuthProvider，注入 token + mock /me 让它恢复到 authenticated；
 * 这样同时验证了「会话恢复完成后才拉服务端」这条时序。
 */
describe("CreatorsPage — pinned topics sync across devices", () => {
  function wireAuthenticated() {
    window.localStorage.setItem("xingyu-satoken", "verify-token");
    mockedAuth.getMe.mockResolvedValue({
      email: "reader@example.com",
      emailVerified: true,
      username: "reader",
    });
    mockedTopics.getTopics.mockResolvedValue([
      topic("t1", "星语"),
      topic("t2", "写作"),
      topic("t3", "技术"),
    ]);
    mockedTopics.getTopicCreators.mockResolvedValue([creatorRow("alice")]);
    mockedUsers.getProfile.mockResolvedValue(profile("alice", false));
    mockedUsers.getUserWorks.mockResolvedValue({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    });
    mockedSettings.get.mockResolvedValue({});
    mockedSettings.update.mockImplementation(async (patch) => patch);
  }

  it("adopts the server pinned topics after login — the cross-device case", async () => {
    wireAuthenticated();
    window.localStorage.setItem("xingyu.creators.pinnedTopics", JSON.stringify(["写作"]));
    mockedSettings.get.mockResolvedValue({ pinnedTopics: ["技术"] });

    renderPage();
    await screen.findByLabelText("创作者列表");
    await waitFor(() => expect(mockedSettings.get).toHaveBeenCalled());
    // 服务端值胜出：面板里「技术」带固定星标，本机的「写作」不再固定。
    await userEvent.click(screen.getByTestId("creators-scope-trigger"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "取消固定 技术" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "固定 写作" })).toBeInTheDocument();
  });

  it("respects an empty server list instead of pushing the local one back", async () => {
    wireAuthenticated();
    window.localStorage.setItem("xingyu.creators.pinnedTopics", JSON.stringify(["写作"]));
    mockedSettings.get.mockResolvedValue({ pinnedTopics: [] });

    renderPage();
    await screen.findByLabelText("创作者列表");
    await waitFor(() => expect(mockedSettings.get).toHaveBeenCalled());

    // 服务端明确是空（另一台设备清空过）：不该把这个设备旧的「写作」推上去。
    await waitFor(() => expect(mockedSettings.update).not.toHaveBeenCalled());
    await userEvent.click(screen.getByTestId("creators-scope-trigger"));
    expect(await screen.findByRole("button", { name: "固定 星语" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "固定 写作" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "取消固定 写作" })).not.toBeInTheDocument();
  });

  it("pushes the local picks up when the server has no key yet", async () => {
    wireAuthenticated();
    window.localStorage.setItem("xingyu.creators.pinnedTopics", JSON.stringify(["写作"]));
    mockedSettings.get.mockResolvedValue({ avatar: "/a.png" });

    renderPage();
    await screen.findByLabelText("创作者列表");

    await waitFor(() =>
      expect(mockedSettings.update).toHaveBeenCalledWith({ pinnedTopics: ["写作"] }),
    );
  });

  it("writes a pin through to the server while logged in", async () => {
    wireAuthenticated();
    mockedSettings.get.mockResolvedValue({ pinnedTopics: [] });

    renderPage();
    await screen.findByLabelText("创作者列表");
    await waitFor(() => expect(mockedSettings.get).toHaveBeenCalled());

    await userEvent.click(screen.getByTestId("creators-scope-trigger"));
    await userEvent.click(screen.getByRole("button", { name: "固定 技术" }));

    await waitFor(() =>
      expect(mockedSettings.update).toHaveBeenCalledWith({ pinnedTopics: ["技术"] }),
    );
  });
});
