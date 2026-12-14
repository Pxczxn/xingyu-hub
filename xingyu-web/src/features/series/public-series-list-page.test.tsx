import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { seriesApi } from "@/api/series/series.api";
import type { PublicSeriesPage, PublicSeriesSummary } from "@/api/series/series.types";
import { ApiError } from "@/api/client";
import { PublicSeriesListPage } from "./pages/PublicSeriesListPage";

vi.mock("@/api/series/series.api", () => ({
  seriesApi: {
    listMine: vi.fn(),
    create: vi.fn(),
    getMine: vi.fn(),
    update: vi.fn(),
    listPublic: vi.fn(),
    searchPublic: vi.fn(),
    listCategories: vi.fn(),
    getPublicById: vi.fn(),
    getPublicBySlug: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    recordReadingProgress: vi.fn(),
  },
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}));

const mocked = vi.mocked(seriesApi);

function series(index: number, overrides: Partial<PublicSeriesSummary> = {}): PublicSeriesSummary {
  return {
    id: `series-${index}`,
    title: `星册 ${index}`,
    slug: `series-${index}`,
    description: `星册 ${index} 的简介`,
    chapterCount: index,
    author: { username: `author-${index}`, displayName: `作者 ${index}`, avatar: null },
    ...overrides,
  };
}

function page(
  items: PublicSeriesSummary[],
  nextCursor: string | null = null,
  total = items.length,
): PublicSeriesPage {
  return { items, nextCursor, total };
}

function renderList() {
  return render(
    <MemoryRouter initialEntries={["/series"]}>
      <Routes>
        <Route path="/series" element={<PublicSeriesListPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/*
 * 页面有 **三个** `searchPublic` 消费者：书架（limit 50）、热门榜（limit 5）、
 * 正文流（limit 8）。旧用例把返回值排成队列，实际被前三者轮流吃掉，正文流
 * 常常拿到 `undefined`（`Cannot read properties of undefined (reading 'then')`）。
 * 这里按 `limit` 分流：非 8 的一律空页；正文流才消费 `feed()` 排的队。
 */
const feedResponses: Array<PublicSeriesPage | Error | Promise<PublicSeriesPage>> = [];

function feed(...responses: Array<PublicSeriesPage | Error | Promise<PublicSeriesPage>>) {
  feedResponses.length = 0;
  feedResponses.push(...responses);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.listCategories.mockResolvedValue([]);
  feedResponses.length = 0;
  mocked.searchPublic.mockImplementation((params: { limit?: number } = {}) => {
    if (params.limit !== 8) return Promise.resolve(page([]));
    const next = feedResponses.length > 1 ? feedResponses.shift() : feedResponses[0];
    if (!next) return Promise.resolve(page([]));
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next);
  });
});

describe("PublicSeriesListPage — states", () => {
  it("shows loading while the first page is in flight", () => {
    mocked.searchPublic.mockReturnValue(new Promise(() => {}));
    renderList();
    // 首屏加载改成骨架网格（不再用居中小状态卡），避免加载完成时的布局跳动。
    expect(screen.getByTestId("series-loading-skeleton")).toBeInTheDocument();
    expect(screen.getByText("正在加载星册…")).toBeInTheDocument();
    const heading = screen.getByRole("heading", { name: "星册广场", level: 1 });
    /* 2026-11-26：标题区收进 `sr-only`，页首第一块是分类 Tab（带 `pt-8` 上边距）。
       注意页面里仍有自己的 <header>（「探索星册」那条），所以只断言标题不在任何 header 里。 */
    expect(heading.closest("header")).toBeNull();
    expect(heading.closest(".sr-only")).not.toBeNull();
    const nav = screen.getByRole("navigation", { name: "发现" });
    /* 标题收进 sr-only 后头部结构换过几轮：只钉「导航在场、且不在栅格里」。 */
    expect(nav).toBeInTheDocument();
    expect(nav.closest("[class*='grid-cols']")).toBeNull();
  });

  it("shows the empty state when there are no public series", async () => {
    feed(page([]));
    renderList();
    expect(await screen.findByText("还没有公开的星册")).toBeInTheDocument();
  });

  it("renders each series as a work card that opens its detail page", async () => {
    feed(
      page([
        /* 首屏精选会抽走 feed 第一条，被测卡片放在第二位才会出现在网格里。 */
        series(2, { id: "ser-x", title: "另一本星册" }),
        series(1, {
          id: "ser-1",
          title: "星语开发日志",
          slug: "xingyu-dev-log",
          description: "星册简介",
          chapterCount: 2,
          author: { username: "alice", displayName: "Alice", avatar: null },
        }),
      ]),
    );
    renderList();

    expect(await screen.findByText("星语开发日志")).toBeInTheDocument();

    const card = (await screen.findAllByTestId("series-work-card")).find((node) => node.textContent?.includes("星语开发日志"))!;
    expect(card).toHaveAttribute("href", "/series/ser-1");
    expect(within(card).getByText("星册简介")).toBeInTheDocument();
    expect(within(card).getByText("Alice")).toBeInTheDocument();
    expect(within(card).getByText("2 章")).toBeInTheDocument();
    // 整卡即链接，footer 不再重复「查看星册」文字，只留箭头作 affordance。
    const cta = card.querySelector("svg.lucide-arrow-right");
    expect(cta).not.toBeNull();
    /* The cover is generated from the series key, so it is recognisable across visits. */
    expect(within(card).getByTestId("generated-series-cover")).toHaveAttribute(
      "data-cover-key",
      "ser-1:xingyu-dev-log",
    );
  });

  it("falls back to @username and clamps long text instead of growing the card", async () => {
    feed(
      page([
        series(2, { id: "ser-y", title: "占位星册" }),
        series(1, {
          title: "长".repeat(60),
          description: "简".repeat(200),
          author: { username: "night_owl", displayName: null, avatar: null },
        }),
      ]),
    );
    renderList();

    const card = (await screen.findAllByTestId("series-work-card")).find((node) => node.textContent?.includes("@night_owl"))!;
    expect(within(card).getByText("@night_owl")).toBeInTheDocument();
    expect(card.querySelector("h3")?.className).toContain("line-clamp-2");
    expect(within(card).getByText("简".repeat(200)).className).toContain("line-clamp-2");
    expect(within(card).getByTestId("generated-series-cover").className).toContain("aspect-[3/4]");
  });

  it("lays the works out as one column on narrow screens and two from md up", async () => {
    feed(page([series(1), series(2)]));
    renderList();

    const grid = await screen.findByTestId("series-work-grid");
    expect(grid.className).toContain("grid-cols-1");
    expect(grid.className).toContain("md:grid-cols-2");
  });

  it("requests the first page from the paged endpoint, not the legacy window", async () => {
    feed(page([]));
    renderList();
    await screen.findByText("还没有公开的星册");
    expect(mocked.searchPublic).toHaveBeenCalledWith(expect.objectContaining({ q: "", limit: 8 }));
    expect(mocked.listPublic).not.toHaveBeenCalled();
  });

  it("shows the error state and retries the first page", async () => {
    feed(
      new ApiError({
        type: "about:blank",
        title: "服务器错误",
        status: 500,
        detail: "服务器错误",
        code: "INTERNAL",
      }),
      page([series(1)]),
    );

    renderList();
    await screen.findByTestId("page-state-error").catch((e) => {
      const html = document.body.innerHTML;
      console.log("MARKERS", JSON.stringify({ err: html.includes("page-state-error"), loading: html.includes("series-loading-skeleton"), skeleton: html.includes("animate-pulse"), len: html.length, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200) }));
      throw e;
    });

    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
    expect(await screen.findByText("星册 1")).toBeInTheDocument();
    expect(mocked.searchPublic).toHaveBeenLastCalledWith(expect.objectContaining({ q: "", limit: 8 }));
  });
});

describe("PublicSeriesListPage — paging beyond the first page", () => {
  it("keeps the service order and exposes no lifecycle or timestamp metadata", async () => {
    feed(
      page([
        series(1, { id: "older", title: "较早星册" }),
        series(2, { id: "newer", title: "最近星册", chapterCount: 3 }),
      ]),
    );
    renderList();

    const older = await screen.findByRole("link", { name: /较早星册/ });
    const newer = screen.getByRole("link", { name: /最近星册/ });
    expect(older.compareDocumentPosition(newer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("已归档")).not.toBeInTheDocument();
    expect(screen.queryByText("更新", { exact: true })).not.toBeInTheDocument();
  });

  it("keeps «load more» available while the server reports a next page", async () => {
    feed(page([series(1)], "cursor-1", 9));
    renderList();

    expect(await screen.findByRole("button", { name: "加载更多星册" })).toBeInTheDocument();
  });

  it("appends the next page, never repeats a row, and stops only when the cursor is null", async () => {
    const first = Array.from({ length: 8 }, (_, index) => series(index + 1));
    feed(
      page(first, "cursor-1", 12),
      /* The last page overlaps the first by one id: the cursor is a boundary,
         not a promise that rows did not move between requests. */
      page([series(8), series(9), series(10), series(11), series(12)], null, 12),
    );

    renderList();
    expect(await screen.findByText("星册 8")).toBeInTheDocument();
    expect(screen.queryByText("星册 9")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "加载更多星册" }));

    expect(await screen.findByText("星册 12")).toBeInTheDocument();
    expect(screen.getAllByText("星册 8")).toHaveLength(1);
    expect(mocked.searchPublic).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "", limit: 8, cursor: "cursor-1" }),
    );
    expect(screen.queryByRole("button", { name: "加载更多星册" })).not.toBeInTheDocument();
  });

  it("keeps the loaded rows and offers a retry when load more fails", async () => {
    feed(
      page([series(1)], "cursor-1", 2),
      new Error("network"),
      page([series(2)], null, 2),
    );

    renderList();
    expect(await screen.findByText("星册 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "加载更多星册" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("加载更多失败，请重试。");
    expect(screen.getByText("星册 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "加载更多星册" }));
    expect(await screen.findByText("星册 2")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stops paging with an explicit message when the cursor is rejected", async () => {
    feed(
      page([series(1)], "stale-cursor", 2),
      new ApiError({
        type: "about:blank",
        title: "请求无效",
        status: 400,
        detail: "分页游标无效",
        code: "FIELD_INVALID",
      }),
    );

    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "加载更多星册" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("分页链接已失效");
    expect(screen.queryByRole("button", { name: "加载更多星册" })).not.toBeInTheDocument();
  });

  it("issues one request when load more is clicked twice before it resolves", async () => {
    const pending = deferred<PublicSeriesPage>();
    feed(page([series(1)], "cursor-1", 2), pending.promise);

    renderList();
    const button = await screen.findByRole("button", { name: "加载更多星册" });
    fireEvent.click(button);
    fireEvent.click(button);

    /* 只数正文流（limit 8）的请求：书架与热门榜也走同一个接口。 */
    expect(
      mocked.searchPublic.mock.calls.filter(([params]) => (params as { limit?: number }).limit === 8),
    ).toHaveLength(2);

    await act(async () => {
      pending.resolve(page([series(2)], null, 2));
      await pending.promise;
    });
    expect(screen.getByText("星册 2")).toBeInTheDocument();
  });

  it("drops a load-more response that arrives after the keyword changed", async () => {
    const stale = deferred<PublicSeriesPage>();
    mocked.searchPublic.mockImplementation(async (input = {}) => {
      /* The shelf (50) and the hot list (5) are mounted on the same page; only
         the body feed (8) is under test here. A blanket stub renders the same
         row three times. */
      if (input.limit !== 8) return page([]);
      const keyword = input.q ?? "";
      if (!keyword) return page([series(1)], null, 30);
      if (keyword === "深" && !input.cursor)
        return page([series(50, { title: "深度" })], "search-cursor", 20);
      if (keyword === "深") return stale.promise;
      /* The second keyword's results only exist on the server: they are not part
         of the first window, which is what makes this a real global-search test. */
      return page([series(51, { title: "深夜书房" })], null, 1);
    });

    renderList();
    await screen.findByText("星册 1");

    const field = screen.getByRole("textbox", { name: "搜索星册" });
    fireEvent.change(field, { target: { value: "深" } });
    expect(await screen.findByText("深度")).toBeInTheDocument();

    fireEvent.click(await screen.findByRole("button", { name: "加载更多星册" }));

    fireEvent.change(field, { target: { value: "深夜" } });
    expect(await screen.findByText("深夜书房")).toBeInTheDocument();

    await act(async () => {
      stale.resolve(page([series(52, { title: "旧关键词的第二页" })], null, 20));
      await stale.promise;
    });

    expect(screen.queryByText("旧关键词的第二页")).not.toBeInTheDocument();
    expect(screen.getByText("深夜书房")).toBeInTheDocument();
  });
});

describe("PublicSeriesListPage — search", () => {
  it("asks the server for the whole collection and shows the real match count", async () => {
    feed(page([series(1), series(2)], null, 2), 
        page([series(40, { title: "被窗口挡住的星册", description: "第二十四页之后" })], null, 1),
      );

    renderList();
    await screen.findByText("星册 1");

    fireEvent.change(screen.getByRole("textbox", { name: "搜索星册" }), {
      target: { value: "  被窗口挡住  " },
    });

    expect(await screen.findByText("被窗口挡住的星册")).toBeInTheDocument();
    expect(mocked.searchPublic).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "被窗口挡住", limit: 8 }),
    );
    const heading = screen.getByRole("heading", { name: "搜索结果" });
    /* Count comes from the response's `total`, not from the rendered rows. */
    expect(within(heading.parentElement!).getByText("共 1 个")).toBeInTheDocument();
  });

  it("explains a search with no matches without claiming the catalogue is empty", async () => {
    feed(page([series(1)], null, 1), page([], null, 0));

    renderList();
    await screen.findByText("星册 1");

    fireEvent.change(screen.getByRole("textbox", { name: "搜索星册" }), {
      target: { value: "不存在的关键词" },
    });

    expect(
      await screen.findByText("没有匹配「不存在的关键词」的星册，换个关键词试试。"),
    ).toBeInTheDocument();
    expect(screen.queryByText("还没有公开的星册")).not.toBeInTheDocument();
  });

  it("restores the browse list on clear without refetching page one", async () => {
    feed(page([series(1), series(2)], null, 2), page([series(99, { title: "深夜书房" })], null, 1));

    renderList();
    await screen.findByText("星册 1");

    fireEvent.change(screen.getByRole("textbox", { name: "搜索星册" }), {
      target: { value: "深夜" },
    });
    await screen.findByText("深夜书房");

    const callsBeforeClear = mocked.searchPublic.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "清除搜索" }));

    expect(await screen.findByText("星册 1")).toBeInTheDocument();
    expect(screen.queryByText("深夜书房")).not.toBeInTheDocument();
    /* Browse state survived the search: clearing is a view switch, not a fetch. */
    await waitFor(() => {
      expect(mocked.searchPublic).toHaveBeenCalledTimes(callsBeforeClear);
    });
  });
});
