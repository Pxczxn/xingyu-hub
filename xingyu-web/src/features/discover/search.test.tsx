import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { discoverApi } from "@/api/discover/discover.api";
import { topicsApi } from "@/api/topics/topics.api";
import { SearchPage } from "./pages/SearchPage";

/*
 * Search tests (Phase 1A): the keyword must come from the URL (?q=),
 * and empty / loading / error / results states must be handled.
 */

vi.mock("@/api/discover/discover.api", () => ({
  discoverApi: {
    search: vi.fn(),
    getDiscoverNav: vi.fn(),
    getExploreFeed: vi.fn(),
    getDiscover: vi.fn(),
  },
}));

const mocked = vi.mocked(discoverApi);

/* 空查询时页面会读一次话题（热门话题入口），这里打桩避免测试打真网络。 */
vi.mock("@/api/topics/topics.api", () => ({ topicsApi: { getTopics: vi.fn() } }));
const topics = vi.mocked(topicsApi.getTopics);

const HITS = [
  {
    objectType: "ARTICLE",
    objectId: "a1",
    title: "Spring 实战笔记",
    summary: "关于 Spring 的一些实践",
  },
];

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SearchPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  topics.mockResolvedValue([]);
  mocked.search.mockResolvedValue({ items: [], total: 0, nextCursor: null });
});

describe("search page", () => {
  it("reads the keyword from the URL and issues the query", async () => {
    mocked.search.mockResolvedValue({
      items: HITS.map((h) => ({
        id: h.objectId,
        title: h.title,
        summary: h.summary,
        objectType: h.objectType,
      })),
      total: 1,
    });

    renderAt("/search?q=spring");

    await waitFor(() => {
      expect(mocked.search).toHaveBeenCalledWith(expect.objectContaining({ q: "spring" }));
    });
    expect(await screen.findByText("Spring 实战笔记")).toBeInTheDocument();
    const hot = screen.getByRole("radio", { name: "热门" });
    expect(hot).toHaveAttribute("aria-checked", "true");
    expect(hot.className).toContain("border-b-2");
    expect(hot.className).toContain("border-primary");
    expect(mocked.search).toHaveBeenCalledWith(expect.objectContaining({ sort: "hot" }));
  });

  it("uses latest when the URL asks for it, and falls back to hot otherwise", async () => {
    renderAt("/search?q=spring&sort=latest");
    await waitFor(() => {
      expect(mocked.search).toHaveBeenCalledWith(
        expect.objectContaining({ q: "spring", sort: "latest" }),
      );
    });

    mocked.search.mockClear();
    renderAt("/search?q=spring&sort=featured");
    await waitFor(() => {
      expect(mocked.search).toHaveBeenCalledWith(
        expect.objectContaining({ q: "spring", sort: "hot" }),
      );
    });
  });

  it("keeps the keyword when the sort changes", async () => {
    renderAt("/search?q=spring");
    await waitFor(() => expect(mocked.search).toHaveBeenCalled());
    mocked.search.mockClear();
    fireEvent.click(screen.getByRole("radio", { name: "最新" }));
    await waitFor(() => {
      expect(mocked.search).toHaveBeenCalledWith(
        expect.objectContaining({ q: "spring", sort: "latest" }),
      );
    });
  });

  it("distinguishes result types and links a user by the canonical username", async () => {
    mocked.search.mockResolvedValue({
      items: [
        { id: "a1", title: "文章结果", objectType: "ARTICLE" },
        { id: "s1", title: "星册结果", objectType: "SERIES" },
        { id: "m1", title: "此刻结果", objectType: "MOMENT" },
        { id: "xchen", title: "X Chen", summary: "公开简介", objectType: "USER" },
      ],
      total: 4,
    });

    renderAt("/search?q=xchen");

    expect(await screen.findByRole("link", { name: "X Chen" })).toHaveAttribute("href", "/u/xchen");
    expect(screen.getByText("@xchen")).toBeInTheDocument();
    /* 结果类型标签跟品牌词汇（v1.1 定稿：用户 → 星友），断言照页面真实文案。 */
    for (const label of ["文章", "星册", "此刻", "星友"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("does not query the API when the query is empty", () => {
    renderAt("/search");
    expect(mocked.search).not.toHaveBeenCalled();
    /* 2026-12-14：空房间换成了一句能读的说明（热门话题取不到时就是它）。 */
    expect(screen.getByText("输入关键词开始搜索")).toBeInTheDocument();
  });

  it("offers hot topics when the query is empty, without querying search", async () => {
    topics.mockResolvedValue([
      { id: "t1", slug: "design", name: "设计", contentCount: 5 },
      { id: "t2", slug: "ai", name: "AI", contentCount: 9 },
    ]);

    renderAt("/search");

    const chip = await screen.findByRole("link", { name: /AI/ });
    expect(chip).toHaveAttribute("href", "/topics/ai");
    expect(screen.getByRole("link", { name: /设计/ })).toHaveAttribute("href", "/topics/design");
    /* 入口本身不触发搜索：读者还没输入任何关键词。 */
    expect(mocked.search).not.toHaveBeenCalled();
  });

  it("shows an empty-result state when nothing matches", async () => {
    mocked.search.mockResolvedValue({ items: [], total: 0 });

    renderAt("/search?q=nothing");

    await waitFor(() => {
      expect(screen.getByTestId("search-no-results")).toBeInTheDocument();
    });
    expect(screen.getByTestId("search-no-results")).toHaveTextContent("nothing");
  });

  it("shows an error state when the search request fails", async () => {
    mocked.search.mockRejectedValue(new Error("boom"));

    renderAt("/search?q=spring");

    await waitFor(() => {
      expect(screen.getByTestId("page-state-error")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("search-results")).not.toBeInTheDocument();
  });
});
