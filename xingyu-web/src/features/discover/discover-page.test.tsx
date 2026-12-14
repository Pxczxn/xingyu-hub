import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@/api/client";
import { discoverApi } from "@/api/discover/discover.api";
import { topicsApi } from "@/api/topics/topics.api";
import { momentsApi } from "@/api/moments/moments.api";
import { interactionsApi } from "@/api/interactions/interactions.api";
import { articlesApi } from "@/api/articles/articles.api";
import type { ContentSummary } from "@/api/common.types";
import { setStoredToken } from "@/lib/storage";
import { AuthProvider } from "@/features/auth/auth.store";
import { DiscoverPage } from "./pages/DiscoverPage";

/*
 * Page-level contracts for /discover.
 *
 * The page is a sidebar of real filters plus the server's feed rendered as a
 * single reading list, in the order the server returned it. Interaction details
 * (switching filters, pagination, stale responses) belong to
 * discover-filters.test.tsx; this file keeps the page honest about loading,
 * topics, feed order and the loading / empty / error states.
 */

vi.mock("@/api/discover/discover.api", () => ({ discoverApi: { getDiscover: vi.fn() } }));
vi.mock("@/api/topics/topics.api", () => ({
  topicsApi: { getTopics: vi.fn(), getTopicCreators: vi.fn() },
}));
vi.mock("@/api/moments/moments.api", () => ({ momentsApi: { getById: vi.fn() } }));
vi.mock("@/api/articles/articles.api", () => ({ articlesApi: { getArticle: vi.fn() } }));
vi.mock("@/api/interactions/interactions.api", () => ({
  interactionsApi: { getComments: vi.fn(), getCommentPreview: vi.fn() },
}));
vi.mock("@/api/auth/auth.api", () => ({
  authApi: {
    getMe: vi.fn(async () => ({ email: "a@b.c", emailVerified: true, username: "me_user" })),
  },
}));

const discover = vi.mocked(discoverApi.getDiscover);
const topics = vi.mocked(topicsApi.getTopics);
const getMoment = vi.mocked(momentsApi.getById);
const getComments = vi.mocked(interactionsApi.getComments);
const getCommentPreview = vi.mocked(interactionsApi.getCommentPreview);
const getArticle = vi.mocked(articlesApi.getArticle);

const article = (
  id: string,
  title: string,
  extra: Partial<ContentSummary> = {},
): ContentSummary => ({ id, title, objectType: "ARTICLE", ...extra });

function feed(...items: ContentSummary[]) {
  return { items, nextCursor: null };
}

/*
 * The page mounts two `getDiscover` consumers: the body feed (limit 20) and the
 * 热门文章 block (`sort: "hot"`, limit 5). A stub that answers both renders every
 * fixture title twice — `findByText` then retries on "multiple matches" until it
 * times out, and an `...Once` queue is spent by the hot call instead of the feed.
 * These helpers answer the hot call with an empty page and take over the body.
 */
function bodyFeed(page: { items: ContentSummary[]; nextCursor: null }) {
  return (input: { sort?: string } = {}) =>
    input.sort === "hot" ? Promise.resolve(feed()) : Promise.resolve(page);
}

function bodyFeedFails(error: unknown) {
  return (input: { sort?: string } = {}) =>
    input.sort === "hot" ? Promise.resolve(feed()) : Promise.reject(error);
}

function renderPage(url = "/discover") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <DiscoverPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  topics.mockResolvedValue([]);
  /* `resetAllMocks` leaves this one returning undefined; the page calls `.then`
     on it whenever a topic exists, and an effect that throws unmounts the tree
     (every later query then times out for the wrong reason). */
  vi.mocked(topicsApi.getTopicCreators).mockResolvedValue([]);
  discover.mockResolvedValue(feed());
  getComments.mockResolvedValue([]);
  getCommentPreview.mockResolvedValue([]);
});

describe("discover page", () => {
  it("shows the loading state while the feed is pending", () => {
    discover.mockReturnValue(new Promise(() => {}));
    topics.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByTestId("page-state-loading")).toBeInTheDocument();
    expect(discover).toHaveBeenCalledWith({ limit: 20 });
  });

  it("loads the feed through the discover API and renders it under the masthead", async () => {
    discover.mockResolvedValue(feed(article("c1", "真实发现内容")));

    renderPage();

    /*
     * 同一篇内容会同时出现在「热门文章」与正文流（两个区块各自独立取数），
     * 所以用 findAll 而不是 find：断言的是"渲染出来了"，不是"只渲染一次"。
     */
    expect((await screen.findAllByText("真实发现内容"))[0]).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /真实发现内容/ })[0]!.querySelector("img")).toBeNull();
    expect(discover).toHaveBeenCalledWith({ limit: 20 });
    expect(topics).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "发现", level: 1 })).toBeInTheDocument();
    const sections = screen.getByRole("navigation", { name: "发现" });
    /* 2026-12-07 IA：推荐 Tab 撤销。2026-12-08 P1：榜单落 /rank、此刻直指 /moments。 */
    expect(within(sections).queryByRole("link", { name: "推荐" })).not.toBeInTheDocument();
    expect(within(sections).getByRole("link", { name: "榜单" })).toHaveAttribute(
      "href",
      "/rank",
    );
    expect(within(sections).getByRole("link", { name: "文章" })).toHaveAttribute(
      "href",
      "/discover?type=ARTICLE",
    );
    expect(within(sections).getByRole("link", { name: "星册" })).toHaveAttribute("href", "/series");
    expect(within(sections).getByRole("link", { name: "创作者" })).toHaveAttribute(
      "href",
      "/creators",
    );
  });

  it("filters topics through the sort bar's 筛选 modal", async () => {
    topics.mockResolvedValue([
      { id: "t-design", slug: "design", name: "设计", contentCount: 3 },
      { id: "t-empty", slug: "zero", name: "空话题", contentCount: 0 },
      { id: "t-ai", slug: "ai", name: "AI", contentCount: 1 },
    ]);
    discover.mockResolvedValue(feed(article("c1", "初始列表内容")));

    renderPage();

    expect((await screen.findAllByText("初始列表内容"))[0]).toBeInTheDocument();
    /* 触发器显示当前话题名；没选时是「筛选」。 */
    const trigger = screen.getByRole("button", { name: "按话题筛选" });
    expect(trigger).toHaveTextContent("筛选");

    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "全部话题" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    /* 全部话题一次铺开：0 条的「空话题」也在，不再折叠；计数紧跟名字。 */
    expect(within(dialog).getByRole("button", { name: "空话题" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /设计/ })).toHaveTextContent("3");

    discover.mockResolvedValue(feed(article("c2", "设计文章")));
    fireEvent.click(within(dialog).getByRole("button", { name: /设计/ }));

    /* 点选即关；触发器第一现场显示话题名。 */
    await waitFor(() =>
      expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("设计");
    expect((await screen.findAllByText("设计文章"))[0]).toBeInTheDocument();
  });

  it("keeps the server feed order and does not promote or regroup featured items", async () => {
    /*
     * Deliberately neither title order nor creation order. The page must render
     * `items` as delivered; picking featured rows out to build an editorial
     * block would reorder this fixture and is the regression this guards against.
     */
    discover.mockImplementation(
      bodyFeed(
        feed(
          article("c3", "丙内容"),
          article("c1", "甲内容", { featured: true }),
          { id: "s2", title: "乙内容", objectType: "SERIES", featured: true },
          article("c2", "丁内容"),
        ),
      ),
    );

    renderPage();

    const titles = [
      await screen.findByText("丙内容"),
      screen.getByText("甲内容"),
      screen.getByText("乙内容"),
      screen.getByText("丁内容"),
    ];
    for (let index = 0; index < titles.length - 1; index += 1) {
      expect(
        titles[index].compareDocumentPosition(titles[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(screen.queryByRole("heading", { name: "更多内容" })).not.toBeInTheDocument();
  });

  it("shows the empty state when the feed has no content", async () => {
    discover.mockResolvedValue(feed());

    renderPage();

    expect(await screen.findByTestId("page-state-empty")).toBeInTheDocument();
    expect(screen.getByText("社区还在生长中")).toBeInTheDocument();
  });

  it("shows the error state when the feed fails and recovers on retry", async () => {
    discover.mockImplementation(bodyFeedFails(new Error("boom")));

    renderPage();

    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();
    expect(screen.queryByText("恢复后的内容")).not.toBeInTheDocument();

    discover.mockResolvedValueOnce(feed(article("c1", "恢复后的内容")));
    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));

    expect((await screen.findAllByText("恢复后的内容"))[0]).toBeInTheDocument();
    expect(screen.queryByTestId("page-state-error")).not.toBeInTheDocument();
  });

  /*
   * 2026-11-26：两类"看起来一样空、实际原因不同"的状态要分开讲。
   * 1) 话题 slug 失效 → 后端 404；过去掉进通用 error 分支，只有"重新加载"，
   *    重试同一个坏 URL 永远失败，页面成死路。
   * 2) 精选池为空 → 后端 200 + 0 条；过去与"筛选无结果"共用文案，用户越试越空。
   */
  it("explains a dead topic link and offers a way out", async () => {
    discover.mockImplementation(
      bodyFeedFails(
        new ApiError({
          type: "about:blank",
          status: 404,
          title: "资源不存在",
          detail: "资源不存在",
          code: "NOT_FOUND",
        }),
      ),
    );

    renderPage("/discover?topic=removed-topic");

    expect((await screen.findAllByText("这个话题不存在或已下线"))[0]).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "重新加载" })).not.toBeInTheDocument();

    discover.mockResolvedValueOnce(feed(article("c1", "全部内容第一篇")));
    fireEvent.click(screen.getByRole("button", { name: "回到全部话题" }));

    await waitFor(() => expect(discover).toHaveBeenLastCalledWith({ limit: 20 }));
    expect((await screen.findAllByText("全部内容第一篇"))[0]).toBeInTheDocument();
  });

  it("separates an empty featured pool from a genuinely empty filter", async () => {
    renderPage("/discover?sort=featured");

    expect((await screen.findAllByText("精选还在挑选中"))[0]).toBeInTheDocument();
    expect(screen.queryByText("暂无符合筛选条件的内容")).not.toBeInTheDocument();

    discover.mockResolvedValueOnce(feed(article("c1", "最新第一篇")));
    fireEvent.click(screen.getByRole("button", { name: "看看最新" }));

    await waitFor(() => expect(discover).toHaveBeenLastCalledWith({ limit: 20 }));
    expect((await screen.findAllByText("最新第一篇"))[0]).toBeInTheDocument();
  });

  it("keeps the feed visible and says so inside the filter dialog when topics fail", async () => {
    topics.mockRejectedValue(new Error("offline"));
    discover.mockResolvedValue(feed(article("c1", "内容仍然可见")));

    renderPage();

    expect((await screen.findAllByText("内容仍然可见"))[0]).toBeInTheDocument();
    /* 话题加载失败不再占页面版面；打开筛选弹窗才看到提示，复位行照常可用。 */
    fireEvent.click(screen.getByRole("button", { name: "按话题筛选" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("话题暂时无法加载。")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "全部话题" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("renders a MOMENT as 此刻 and expands its own body, leaving comments to the moment page", async () => {
    setStoredToken("tok");
    discover.mockImplementation(
      bodyFeed(
        feed({
          id: "m1",
          title: "一条此刻",
          objectType: "MOMENT",
          authorName: "林深",
          summary: "此刻摘要",
        }),
      ),
    );
    getMoment.mockResolvedValue({
      id: "m1",
      body: "这是此刻正文。",
      authorId: "u1",
      authorUsername: "lin",
      authorDisplayName: "林深",
      createdAt: "2026-10-30T00:00:00Z",
      likeCount: 2,
      commentCount: 1,
      liked: false,
    });

    renderPage();

    const title = await screen.findByText("一条此刻");
    expect(within(title.closest("li")!).getByText("此刻")).toBeInTheDocument();

    fireEvent.click(title);

    expect((await screen.findAllByText("这是此刻正文。"))[0]).toBeInTheDocument();
    await waitFor(() => expect(getMoment).toHaveBeenCalledWith("m1"));
    /* The sheet shows a comment preview only where the backend serves one
       (ARTICLE / SERIES). A moment's thread stays on its own page, so asking
       would only produce a 404 — the sheet must not ask. */
    expect(getCommentPreview).not.toHaveBeenCalled();
    expect(getComments).not.toHaveBeenCalled();
    expect(getArticle).not.toHaveBeenCalled();
  });

  it("lays the page out as a single-column borderless reading list", async () => {
    discover.mockImplementation(
      bodyFeed(
        feed(
          article("c1", "版式文章", {
            summary: "一行摘要",
            authorName: "林深",
            cover: "/cover.jpg",
            likeCount: 3,
          }),
        ),
      ),
    );

    renderPage("/discover?type=ARTICLE");

    /* 页首身份只留语义：h1 与导语在 `sr-only` 里，视觉第一块是分类 Tab。 */
    const heading = await screen.findByRole("heading", { name: "发现", level: 1 });
    expect(screen.getByText("顺着话题，把下一篇想读完的文章找出来。")).toBeInTheDocument();
    expect(heading.closest(".sr-only")).not.toBeNull();
    const tabsBar = heading.closest(".sr-only")?.nextElementSibling as HTMLElement;
    expect(tabsBar.className).toContain("discover-tabs-bar");
    const nav = within(tabsBar).getByRole("navigation", { name: "发现" });
    expect(tabsBar.querySelector("nav")).toBe(nav);

    /* 2026-12-07 IA 收敛：左轨（话题侧栏）撤销，内容单列全宽，
       不再有 `.discover-layout` 网格，也没有 complementary 轨道。 */
    expect(document.querySelector(".discover-layout")).toBeNull();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    const content = document.querySelector("[aria-label='发现内容']");
    expect(content).not.toBeNull();
    expect(content?.className).toContain("min-w-0");
    expect(content?.className).not.toContain("col-span");
    expect(nav.compareDocumentPosition(content!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    /* 2026-12-07：文章 Tab 高亮（/discover?type=ARTICLE），榜单 Tab 不带 aria-current，
       且高亮只靠下划线，不再与分类胶囊混用。 */
    const selectedTab = within(nav).getByRole("link", { name: "文章" });
    expect(selectedTab.getAttribute("aria-current")).toBe("page");
    expect(selectedTab.className).toContain("border-b-2");
    expect(selectedTab.className).toContain("border-primary");
    const rankingTab = within(nav).getByRole("link", { name: "榜单" });
    expect(rankingTab.getAttribute("aria-current")).toBeNull();
    expect(rankingTab.className).toContain("border-transparent");

    /* 排序是列表级筛选，选中只加粗变墨色，不再与分类 Tab 抢同一套胶囊外观。
       全局排序条定稿顺序：精选 · 兴趣 · 最热 · 最新。 */
    const sortGroup = screen.getByRole("radiogroup", { name: "排序" });
    expect(sortGroup.className).not.toContain("gap-1");
    const sortLabels = ["精选", "兴趣", "最热", "最新"];
    const sortButtons = sortLabels.map((label) => screen.getByRole("radio", { name: label }));
    for (let index = 0; index < sortButtons.length - 1; index += 1) {
      expect(
        sortButtons[index].compareDocumentPosition(sortButtons[index + 1]) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(sortButtons[index].className).not.toContain("rounded-full");
    }
    expect(screen.getByRole("radio", { name: "最新" })).toHaveAttribute("aria-checked", "true");
    /* 筛选入口在排序文字右侧：细分隔线 + 触发器。 */
    expect(screen.getByRole("button", { name: "按话题筛选" })).toBeInTheDocument();

    /*
     * 2026-12-14：发现行是真正的 `<Link>`——普通左键就地展开，修饰键/中键/右键
     * 交回浏览器（新标签、复制链接、读屏「链接」语义）。
     */
    const row = screen.getAllByRole("link", { name: /版式文章/ })[0];
    expect(row).toHaveAttribute("href", "/articles/c1");
    expect(row.className).toContain("discover-row");
    expect(row.className).not.toContain("border");
    expect(row.className).toContain("hover:bg-surface-sunken/60");
    expect(within(row).getByText("一行摘要")).toBeInTheDocument();
    expect(row).toHaveTextContent("3 赞");
    const cover = row.querySelector("img");
    expect(cover?.className).toContain("w-[180px]");
    expect(cover?.className).toContain("h-[120px]");
    expect(cover?.className).toContain("rounded-control");
    expect(cover?.className).toContain("object-cover");
    expect(screen.queryByRole("link", { name: /阅读全文/ })).not.toBeInTheDocument();
  });
});
