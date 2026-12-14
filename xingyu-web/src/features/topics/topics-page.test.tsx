import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { discoverApi } from "@/api/discover/discover.api";
import { topicsApi } from "@/api/topics/topics.api";
import type { ContentSummary } from "@/api/common.types";
import { AuthProvider } from "@/features/auth/auth.store";
import { TopicsPage } from "./pages/TopicsPage";

/*
 * 榜单页测试（2026-12-08 P0 数据架构定稿）。
 *
 * 三榜各自独立取数（type=ARTICLE/MOMENT/SERIES 各一发），封顶 Top 20、
 * 无加载更多、口径收敛为 最热|最新。发现流 feed 形态的细节由 discover-page.test
 * 与 discover-filters.test 覆盖，这里钉住榜单页自身的事实：
 *   1. 页面身份是「榜单」，三组榜同名渲染；
 *   2. 三榜独立请求契约（含话题只传文章榜）；
 *   3. 名次组内起算、Top 3 强调、热度证据各报各的（赞 / 赞 / 订阅）；
 *   4. 组级失败互不拖垮、重试独立；空态说明 + 出口；
 *   5. 口径子集 + URL 语义与发现页一致。
 */

vi.mock("@/api/discover/discover.api", () => ({ discoverApi: { getDiscover: vi.fn() } }));
vi.mock("@/api/topics/topics.api", () => ({
  /* 右栏「话题创作者」也走 topicsApi；不桩它，effect 同步抛错整树卸载。 */
  topicsApi: { getTopics: vi.fn(), getTopicCreators: vi.fn() },
}));
vi.mock("@/api/moments/moments.api", () => ({ momentsApi: { getById: vi.fn() } }));
vi.mock("@/api/articles/articles.api", () => ({ articlesApi: { getArticle: vi.fn() } }));
vi.mock("@/api/interactions/interactions.api", () => ({
  interactionsApi: { getComments: vi.fn(), getCommentPreview: vi.fn() },
}));
vi.mock("@/api/auth/auth.api", () => ({
  authApi: {
    getMe: vi.fn(async () => ({ email: "a@b.c", emailVerified: false })),
    login: vi.fn(),
    logout: vi.fn(),
    getPublicConfig: vi.fn(),
    getCaptcha: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendEmailVerification: vi.fn(),
    requestPasswordRecovery: vi.fn(),
    resetPassword: vi.fn(),
    forceChangePassword: vi.fn(),
    sendRegisterSms: vi.fn(),
  },
}));

const discover = vi.mocked(discoverApi.getDiscover);
const topics = vi.mocked(topicsApi.getTopics);
const topicCreators = vi.mocked(topicsApi.getTopicCreators);

function content(id: string, title: string, extra: Partial<ContentSummary> = {}) {
  return {
    id,
    title,
    objectType: "ARTICLE" as const,
    authorName: "林深",
    likeCount: 42,
    ...extra,
  };
}

function renderPage(url = "/topics") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <TopicsPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  topicCreators.mockResolvedValue([]);
  topics.mockResolvedValue([
    { id: "t1", slug: "ai", name: "AI", followerCount: 3, contentCount: 1 },
    { id: "t2", slug: "design", name: "设计", followerCount: 5, contentCount: 10 },
  ]);
  discover.mockImplementation(async (input) => {
    if (input?.type === "SERIES") {
      return {
        items: [
          content("s1", "一个星册", { objectType: "SERIES", subscriberCount: 12 }),
        ],
        nextCursor: null,
      };
    }
    if (input?.type === "MOMENT") {
      return { items: [content("m1", "一条此刻", { objectType: "MOMENT", authorName: undefined })], nextCursor: null };
    }
    return { items: [content("a1", "收音机里有人在念信")], nextCursor: null };
  });
});

describe("topics page — 三榜独立取数", () => {
  it("keeps the ranking page identity in the shared discover shell", async () => {
    renderPage();
    const heading = screen.getByRole("heading", { name: "榜单", level: 1 });
    /* 与发现页同构：标题只在 sr-only 里，视觉页首是吸顶 Tab 栏。 */
    expect(heading.closest("header")).toBeNull();
    expect(heading.closest(".sr-only")).not.toBeNull();
    expect(screen.getByRole("navigation", { name: "发现" })).toBeInTheDocument();
    /* 三榜照常渲染。 */
    expect(await screen.findByText("收音机里有人在念信")).toBeInTheDocument();
    expect(await screen.findByText("一条此刻")).toBeInTheDocument();
    expect(await screen.findByText("一个星册")).toBeInTheDocument();
  });

  it("issues one request per board — no shared mixed feed", async () => {
    renderPage();
    await screen.findByRole("list", { name: "星册榜" });
    /* 三榜各一发：type 切分是数据架构，不再靠客户端 filter 挤占同一条流。 */
    expect(discover).toHaveBeenCalledWith({ type: "ARTICLE", limit: 20 });
    expect(discover).toHaveBeenCalledWith({ type: "MOMENT", limit: 20 });
    expect(discover).toHaveBeenCalledWith({ type: "SERIES", limit: 20 });
    /* 混合流请求不复存在。 */
    expect(discover).not.toHaveBeenCalledWith({ limit: 20 });
  });

  it("narrows the topic filter to the article board only", async () => {
    renderPage("/topics?topic=ai");
    await screen.findByRole("list", { name: "星册榜" });
    /* 话题只归类文章（后端硬编码 ARTICLE）——其它两榜带着 topic 只会得到空表。 */
    expect(discover).toHaveBeenCalledWith({ type: "ARTICLE", limit: 20, topic: "ai" });
    expect(discover).toHaveBeenCalledWith({ type: "MOMENT", limit: 20 });
    expect(discover).toHaveBeenCalledWith({ type: "SERIES", limit: 20 });
  });

  it("caps boards at Top N — no load-more, cursor ignored", async () => {
    discover.mockImplementation(async (input) =>
      input?.type === "ARTICLE"
        ? {
            items: Array.from({ length: 20 }, (_, i) => content(`a${i}`, `第一页第${i + 1}条`)),
            nextCursor: "next",
          }
        : { items: [], nextCursor: null },
    );
    renderPage();
    await screen.findByText("第一页第1条");

    const articles = screen.getByRole("region", { name: "文章榜" });
    /* 初始可见 10 条：头版精选 1 + 榜行 9（折叠按钮单独计数）；11 条起在「展开全部」后。 */
    expect(
      within(within(articles).getByRole("list", { name: "文章榜" })).getAllByRole("button"),
    ).toHaveLength(9);
    expect(within(articles).getByRole("button", { name: "第 1 名：第一页第1条" })).toBeInTheDocument();
    expect(within(articles).getByRole("button", { name: "展开全部 20 条" })).toBeInTheDocument();
    expect(screen.queryByText("第一页第20条")).not.toBeInTheDocument();
    /* 榜单封顶：即使服务端给了游标，也没有"加载更多"——那是流，不是榜。 */
    expect(screen.queryByText("加载更多")).not.toBeInTheDocument();
    expect(screen.queryByTestId("load-more-sentinel")).not.toBeInTheDocument();
  });

  it("narrows the sort control to 最热|最新 — 精选/兴趣 are not rankings", async () => {
    renderPage();
    await screen.findByRole("list", { name: "星册榜" });
    const group = screen.getByRole("radiogroup", { name: "排序" });
    expect(within(group).getByRole("radio", { name: "最热" })).toBeInTheDocument();
    expect(within(group).getByRole("radio", { name: "最新" })).toBeInTheDocument();
    expect(within(group).queryByRole("radio", { name: "精选" })).not.toBeInTheDocument();
    expect(within(group).queryByRole("radio", { name: "兴趣" })).not.toBeInTheDocument();
  });

  it("writes sort=hot into the URL and refetches every board with it", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("list", { name: "星册榜" });

    await user.click(screen.getByRole("radio", { name: "最热" }));
    await waitFor(() => {
      expect(discover).toHaveBeenLastCalledWith({ type: "SERIES", limit: 20, sort: "hot" });
    });
    expect(discover).toHaveBeenCalledWith({ type: "ARTICLE", limit: 20, sort: "hot" });
    expect(discover).toHaveBeenCalledWith({ type: "MOMENT", limit: 20, sort: "hot" });
    expect(screen.getByRole("radio", { name: "最热" })).toHaveAttribute("aria-checked", "true");
  });

  it("reads the initial sort from the URL", async () => {
    renderPage("/topics?sort=hot");
    await screen.findByRole("list", { name: "星册榜" });
    expect(discover).toHaveBeenCalledWith({ type: "ARTICLE", limit: 20, sort: "hot" });
    expect(screen.getByRole("radio", { name: "最热" })).toHaveAttribute("aria-checked", "true");
  });

  it("renders boards — server order, podium emphasized, honest heat", async () => {
    discover.mockImplementation(async (input) => {
      if (input?.type === "SERIES") {
        return {
          items: [
            content("s1", "星册第一名", { objectType: "SERIES", subscriberCount: 12 }),
            content("s2", "星册第二名", { objectType: "SERIES", subscriberCount: undefined }),
          ],
          nextCursor: null,
        };
      }
      if (input?.type === "MOMENT") {
        return {
          items: [
            content("m1", "此刻第一名", { objectType: "MOMENT", authorName: undefined, likeCount: 7 }),
            content("m2", "此刻第二名", { objectType: "MOMENT", authorName: undefined }),
          ],
          nextCursor: null,
        };
      }
      return {
        items: [
          content("a1", "文章第一名", { likeCount: 99 }),
          content("a2", "文章第二名", { likeCount: 3 }),
          content("a3", "文章第三名", { likeCount: 1 }),
          content("a4", "文章第四名", { likeCount: undefined }),
        ],
        nextCursor: null,
      };
    });
    renderPage();

    /*
     * 文章榜带「头版精选」：第 1 名升级成 lead 大卡（role=button，aria-label
     * 带名次），榜列表从第 2 名起算 —— 顺序仍是服务端给的，客户端不重排。
     */
    const articlesRegion = await screen.findByRole("region", { name: "文章榜" });
    const articleLead = within(articlesRegion).getByRole("button", {
      name: "第 1 名：文章第一名",
    });
    const articleRows = within(
      within(articlesRegion).getByRole("list", { name: "文章榜" }),
    ).getAllByRole("button");
    const momentRows = within(
      await screen.findByRole("list", { name: "此刻榜" }),
    ).getAllByRole("button");
    const seriesRows = within(
      await screen.findByRole("list", { name: "星册榜" }),
    ).getAllByRole("button");
    expect(articleRows).toHaveLength(3);
    expect(momentRows).toHaveLength(2);
    expect(seriesRows).toHaveLength(2);

    expect(within(articleLead).getByText("文章第一名")).toBeInTheDocument();
    expect(within(articleRows[0]).getByText("文章第二名")).toBeInTheDocument();
    expect(within(momentRows[1]).getByText("此刻第二名")).toBeInTheDocument();

    /* Top 3 上领奖台（data-stage 驱动 accent 强调），第 4 名起无标记。 */
    expect(within(articleRows[0]).getByText("2")).toHaveAttribute("data-stage", "true");
    expect(within(articleRows[2]).getByText("4")).not.toHaveAttribute("data-stage");
    /* 热度证据：显赞数（数字 + sr-only「赞」，被图标拆成两段）——头版精选与榜行
       都如实报数；没上报的行不编数字。 */
    expect(within(articleLead).getByText("99")).toBeInTheDocument();
    expect(within(articleLead).getByText("赞")).toBeInTheDocument();
    expect(within(articleRows[0]).getByText("3")).toBeInTheDocument();
    expect(within(articleRows[0]).getByText("赞")).toBeInTheDocument();
    expect(within(articleRows[2]).queryByText(/赞/)).not.toBeInTheDocument();
    /* 星册的热度证据是订阅数——它是星册的参与信号，赞数不同质不混用。 */
    expect(within(seriesRows[0]).getByText("12 订阅")).toBeInTheDocument();
    expect(within(seriesRows[0]).queryByText(/赞/)).not.toBeInTheDocument();
    expect(within(seriesRows[1]).queryByText(/订阅/)).not.toBeInTheDocument();
  });

  it("keeps a failing board independent — retry refetches only through its key", async () => {
    discover.mockImplementation(async (input) => {
      if (input?.type === "SERIES") throw new Error("boom");
      if (input?.type === "MOMENT") return { items: [], nextCursor: null };
      return { items: [content("a1", "文章仍在")], nextCursor: null };
    });
    renderPage();

    expect(await screen.findByText("星册榜暂时无法加载。")).toBeInTheDocument();
    expect(await screen.findByText("文章仍在")).toBeInTheDocument();

    discover.mockImplementation(async (input) => {
      if (input?.type === "SERIES") {
        return {
          items: [content("s1", "重试成功", { objectType: "SERIES", subscriberCount: 3 })],
          nextCursor: null,
        };
      }
      if (input?.type === "MOMENT") return { items: [], nextCursor: null };
      return { items: [content("a1", "文章仍在")], nextCursor: null };
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("重试成功")).toBeInTheDocument();
  });

  it("says so when a board is empty instead of rendering a shell", async () => {
    discover.mockImplementation(async (input) => {
      if (input?.type === "ARTICLE") return { items: [content("a1", "只有文章", { likeCount: 2 })], nextCursor: null };
      return { items: [], nextCursor: null };
    });
    renderPage();

    await screen.findByText("只有文章");
    expect(screen.getByText("此刻榜还没有内容")).toBeInTheDocument();
    /* 星册榜空态是「被订阅才会出现」的解释 + 出口，不再复述榜名。 */
    expect(screen.getByText("当一本星册开始被订阅，它就会出现在这里。")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /去看看星册/ })).toHaveAttribute("href", "/series");
  });
});
