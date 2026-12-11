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
vi.mock("@/api/topics/topics.api", () => ({ topicsApi: { getTopics: vi.fn() } }));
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

    const articles = screen.getByRole("list", { name: "文章榜" });
    expect(within(articles).getAllByRole("button")).toHaveLength(20);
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

    const articles = await screen.findByRole("list", { name: "文章榜" });
    const moments = await screen.findByRole("list", { name: "此刻榜" });
    const series = await screen.findByRole("list", { name: "星册榜" });
    const articleRows = within(articles).getAllByRole("button");
    const momentRows = within(moments).getAllByRole("button");
    const seriesRows = within(series).getAllByRole("button");
    expect(articleRows).toHaveLength(4);
    expect(momentRows).toHaveLength(2);
    expect(seriesRows).toHaveLength(2);

    /* 名次就是服务端给的顺序，客户端从不重排。 */
    expect(within(articleRows[0]).getByText("文章第一名")).toBeInTheDocument();
    expect(within(momentRows[1]).getByText("此刻第二名")).toBeInTheDocument();

    /* Top 3 上领奖台（data-stage 驱动视觉重做后的 accent 强调），第 4 名起无标记。 */
    expect(within(articleRows[0]).getByText("1")).toHaveAttribute("data-stage", "true");
    expect(within(articleRows[3]).getByText("4")).not.toHaveAttribute("data-stage");
    /* 热度证据：文章显赞数（数字 + sr-only「赞」，被图标拆成两段），没上报的行不编数字。 */
    expect(within(articleRows[0]).getByText("99")).toBeInTheDocument();
    expect(within(articleRows[0]).getByText("赞")).toBeInTheDocument();
    expect(within(articleRows[3]).queryByText(/赞/)).not.toBeInTheDocument();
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
    expect(screen.getByText("星册榜还没有内容")).toBeInTheDocument();
    /* 空态给出口，不给死胡同。 */
    expect(screen.getByRole("link", { name: "去看看星册" })).toHaveAttribute("href", "/series");
  });
});
