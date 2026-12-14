import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "@/api/client";
import { articlesApi } from "@/api/articles/articles.api";
import type { MyArticleSummary, TrashItem } from "@/api/articles/articles.types";
import { momentsApi } from "@/api/moments/moments.api";
import { MY_MOMENTS_LIMIT, type MomentView } from "@/api/moments/moments.types";
import { ContentListPage } from "./ContentListPage";

vi.mock("@/api/articles/articles.api", () => ({
  articlesApi: {
    listMine: vi.fn(),
    listTrash: vi.fn(),
    trash: vi.fn(),
    restoreFromTrash: vi.fn(),
  },
}));

vi.mock("@/api/moments/moments.api", () => ({
  momentsApi: {
    listMine: vi.fn(),
    trash: vi.fn(),
  },
}));

const mocked = vi.mocked(articlesApi);
const mockedMoments = vi.mocked(momentsApi);

function article(over: Partial<MyArticleSummary> = {}): MyArticleSummary {
  return {
    id: "art-1",
    status: "DRAFT",
    title: "我的草稿",
    categoryId: null,
    updatedAt: "2026-09-28T02:00:00Z",
    ...over,
  };
}

function trashItem(over: Partial<TrashItem> = {}): TrashItem {
  return {
    objectType: "ARTICLE",
    objectId: "art-9",
    title: "被回收的文章",
    trashedAt: "2026-09-27T02:00:00Z",
    ...over,
  };
}

function renderPage(initialEntry = "/studio/content") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/studio/content" element={<ContentListPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.listMine.mockResolvedValue([]);
  mocked.listTrash.mockResolvedValue([]);
  mockedMoments.listMine.mockResolvedValue([]);
});

describe("ContentListPage", () => {
  it("shows loading while the owner list is in flight", () => {
    mocked.listMine.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByTestId("page-state-loading")).toBeInTheDocument();
  });

  it("offers a visible 新建文章 link to the editor", async () => {
    // THE regression this page fixes: the editor existed but had no entry point.
    renderPage();
    const link = await screen.findByRole("link", { name: "新建文章" });
    expect(link).toHaveAttribute("href", "/studio/content/new");
  });

  it("renders only the 新建文章 link as the create entry — no dead links", async () => {
    renderPage();
    await screen.findByTestId("content-counters");
    const hrefs = screen
      .getAllByRole("link")
      .map((el) => el.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    /* Every link must resolve to a route the V2 router actually declares:
       内容列表自身、子页签（星册/审核记录）、以及此刻的新建入口 /moments
       （此刻发布即公开，没有编辑器路由）。 */
    const allowed = ["/studio/content", "/studio/series", "/studio/submissions", "/moments"];
    for (const href of hrefs) {
      expect(allowed.some((prefix) => href.startsWith(prefix))).toBe(true);
    }
  });

  it("shows an empty state when the author has no articles", async () => {
    renderPage();
    expect(await screen.findByText("还没有文章")).toBeInTheDocument();
  });

  it("renders article rows with title, status and edit links", async () => {
    mocked.listMine.mockResolvedValue([article({ id: "art-1", title: "第一篇" })]);
    renderPage();
    expect(await screen.findByText("第一篇")).toBeInTheDocument();
    // Scoped to the row list: "草稿" also appears as a counter label.
    expect(screen.getByTestId("content-rows")).toHaveTextContent("草稿");
    /* 草稿的主操作叫「继续写」——「编辑」是通用动词，这里是在续写一件未完成的稿。 */
    expect(screen.getByRole("link", { name: "继续写" })).toHaveAttribute(
      "href",
      "/studio/content/art-1",
    );
    expect(screen.getByRole("link", { name: "版本历史" })).toHaveAttribute(
      "href",
      "/studio/content/art-1/versions",
    );
  });

  it("falls back to a placeholder for a null title", async () => {
    mocked.listMine.mockResolvedValue([article({ title: null })]);
    renderPage();
    expect(await screen.findByText("无标题文章")).toBeInTheDocument();
  });

  it("renders per-status counters from the whole list", async () => {
    mocked.listMine.mockResolvedValue([
      article({ id: "1", status: "PUBLISHED" }),
      article({ id: "2", status: "PUBLISHED" }),
      article({ id: "3", status: "DRAFT" }),
      article({ id: "4", status: "REVIEW" }),
    ]);
    renderPage();
    const counters = await screen.findByTestId("content-counters");
    expect(counters).toHaveTextContent("2");
    expect(counters).toHaveTextContent("已发布");
    expect(counters).toHaveTextContent("审核中");
  });

  it("filters to a tab via the query parameter", async () => {
    mocked.listMine.mockResolvedValue([
      article({ id: "1", status: "PUBLISHED", title: "已发布的" }),
      article({ id: "2", status: "DRAFT", title: "草稿篇" }),
    ]);
    renderPage("/studio/content?tab=published");
    expect(await screen.findByText("已发布的")).toBeInTheDocument();
    expect(screen.queryByText("草稿篇")).not.toBeInTheDocument();
  });

  it("falls back to 全部内容 for an unrecognised tab value", async () => {
    mocked.listMine.mockResolvedValue([article({ title: "仍然可见" })]);
    renderPage("/studio/content?tab=nonsense");
    // A bad URL must not masquerade as "you have no articles".
    expect(await screen.findByText("仍然可见")).toBeInTheDocument();
  });

  it("shows a tab-specific empty state", async () => {
    renderPage("/studio/content?tab=reviewing");
    expect(await screen.findByText("没有审核中的文章")).toBeInTheDocument();
  });

  it("surfaces list errors with a reload control", async () => {
    mocked.listMine.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "请先登录",
        status: 401,
        detail: "请先登录",
        code: "AUTH_REQUIRED",
      }),
    );
    renderPage();
    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();
    expect(screen.queryByTestId("content-rows")).not.toBeInTheDocument();
  });

  it("does not offer 移入回收站 while an article is in the review queue", async () => {
    // TrashService rejects in-review articles with 409, so no button must exist.
    mocked.listMine.mockResolvedValue([
      article({ id: "r1", status: "IN_REVIEW", title: "审核中的" }),
    ]);
    renderPage();
    await screen.findByText("审核中的");
    expect(screen.queryByRole("button", { name: "移入回收站" })).not.toBeInTheDocument();
  });

  it("offers 移入回收站 for a draft and refreshes after success", async () => {
    mocked.listMine.mockResolvedValue([article({ id: "d1", status: "DRAFT" })]);
    mocked.trash.mockResolvedValue(trashItem({ objectId: "d1" }));
    renderPage();
    const button = await screen.findByRole("button", { name: "移入回收站" });
    fireEvent.click(button);
    await waitFor(() => expect(mocked.trash).toHaveBeenCalledWith("d1"));
    // Re-fetched rather than locally patched, so the counters stay truthful.
    expect(mocked.listMine).toHaveBeenCalledTimes(2);
  });

  it("shows the backend detail when trashing fails", async () => {
    mocked.listMine.mockResolvedValue([article({ id: "d1", status: "DRAFT" })]);
    mocked.trash.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "冲突",
        status: 409,
        detail: "审核中的文章不可移入回收站",
        code: "CONFLICT",
      }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "移入回收站" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("审核中的文章不可移入回收站");
  });
});

describe("ContentListPage — title search", () => {
  const rows = [
    article({ id: "1", status: "DRAFT", title: "星空观测笔记" }),
    article({ id: "2", status: "DRAFT", title: "City Lights" }),
    article({ id: "3", status: "PUBLISHED", title: "星空下的城市" }),
  ];

  it("offers a search box once the list has content", async () => {
    mocked.listMine.mockResolvedValue(rows);
    renderPage();
    expect(await screen.findByRole("searchbox", { name: "搜索文章" })).toBeInTheDocument();
  });

  it("withholds the search box when there is nothing it could search", async () => {
    // The default mock resolves to []; a dead input is worse than no input.
    renderPage();
    await screen.findByTestId("content-counters");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("withholds the search box on the trash tab — that tab is a different endpoint", async () => {
    mocked.listMine.mockResolvedValue(rows);
    mocked.listTrash.mockResolvedValue([trashItem()]);
    renderPage("/studio/content?tab=trash");
    await screen.findByTestId("trash-rows");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("narrows the list to matching titles", async () => {
    mocked.listMine.mockResolvedValue(rows);
    renderPage();
    const box = await screen.findByRole("searchbox", { name: "搜索文章" });
    fireEvent.change(box, { target: { value: "星空" } });
    const list = screen.getByTestId("content-rows");
    expect(list).toHaveTextContent("星空观测笔记");
    expect(list).toHaveTextContent("星空下的城市");
    expect(list).not.toHaveTextContent("City Lights");
  });

  it("matches case-insensitively so part-English titles are findable", async () => {
    mocked.listMine.mockResolvedValue(rows);
    renderPage();
    fireEvent.change(await screen.findByRole("searchbox", { name: "搜索文章" }), {
      target: { value: "city lights" },
    });
    expect(screen.getByTestId("content-rows")).toHaveTextContent("City Lights");
  });

  it("searches WITHIN the active tab rather than across it", async () => {
    // The highlighted tab has to mean what it says: a published piece must not
    // appear while 草稿 is selected.
    mocked.listMine.mockResolvedValue(rows);
    renderPage("/studio/content?tab=drafts");
    fireEvent.change(await screen.findByRole("searchbox", { name: "搜索文章" }), {
      target: { value: "星空" },
    });
    const list = screen.getByTestId("content-rows");
    expect(list).toHaveTextContent("星空观测笔记");
    expect(list).not.toHaveTextContent("星空下的城市");
  });

  it("says the search found nothing instead of claiming the author has no articles", async () => {
    mocked.listMine.mockResolvedValue(rows);
    renderPage();
    fireEvent.change(await screen.findByRole("searchbox", { name: "搜索文章" }), {
      target: { value: "不存在的关键词" },
    });
    expect(screen.getByText("没有匹配的文章")).toBeInTheDocument();
    expect(screen.queryByText("还没有文章")).not.toBeInTheDocument();
    expect(screen.queryByTestId("content-rows")).not.toBeInTheDocument();
  });

  it("keeps the tab's own empty copy when the query is not why it is empty", async () => {
    mocked.listMine.mockResolvedValue([article({ id: "1", status: "DRAFT", title: "草稿篇" })]);
    renderPage("/studio/content?tab=reviewing");
    fireEvent.change(await screen.findByRole("searchbox", { name: "搜索文章" }), {
      target: { value: "草稿" },
    });
    expect(screen.getByText("没有审核中的文章")).toBeInTheDocument();
    expect(screen.queryByText("没有匹配的文章")).not.toBeInTheDocument();
  });

  it("offers 清除搜索 as a button — a control that navigates nowhere must not be a link", async () => {
    // Contract: every <Link> on this page resolves into /studio/content.
    mocked.listMine.mockResolvedValue(rows);
    renderPage();
    expect(screen.queryByRole("button", { name: "清除搜索" })).not.toBeInTheDocument();
    fireEvent.change(await screen.findByRole("searchbox", { name: "搜索文章" }), {
      target: { value: "星空" },
    });
    fireEvent.click(screen.getByRole("button", { name: "清除搜索" }));
    const list = screen.getByTestId("content-rows");
    expect(list).toHaveTextContent("City Lights");
    expect(screen.queryByRole("button", { name: "清除搜索" })).not.toBeInTheDocument();
  });
});

describe("ContentListPage — trash tab", () => {
  it("fetches the trash endpoint lazily, only when the tab is opened", async () => {
    renderPage();
    await screen.findByTestId("content-counters");
    // Never touched while the default tab is active.
    expect(mocked.listTrash).not.toHaveBeenCalled();
  });

  it("lists trashed articles and offers restore", async () => {
    mocked.listTrash.mockResolvedValue([trashItem({ objectId: "art-9", title: "旧稿" })]);
    renderPage("/studio/content?tab=trash");
    expect(await screen.findByText("旧稿")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "恢复" })).toBeInTheDocument();
  });

  it("offers restore only — permanent deletion is never a dead button", async () => {
    mocked.listTrash.mockResolvedValue([trashItem()]);
    renderPage("/studio/content?tab=trash");
    await screen.findByTestId("trash-rows");
    expect(screen.getByRole("button", { name: "恢复" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /删除/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /彻底/ })).not.toBeInTheDocument();
  });

  it("restores an article and refreshes both the trash and the owner list", async () => {
    mocked.listTrash.mockResolvedValue([trashItem({ objectId: "art-9" })]);
    mocked.restoreFromTrash.mockResolvedValue(undefined);
    renderPage("/studio/content?tab=trash");
    fireEvent.click(await screen.findByRole("button", { name: "恢复" }));
    await waitFor(() => expect(mocked.restoreFromTrash).toHaveBeenCalledWith("art-9"));
    // Called once to open the tab, again after the restore.
    expect(mocked.listTrash).toHaveBeenCalledTimes(2);
    expect(mocked.listMine).toHaveBeenCalledTimes(2);
  });

  it("surfaces a 404 detail when the article is no longer in the trash", async () => {
    mocked.listTrash.mockResolvedValue([trashItem({ objectId: "art-9" })]);
    mocked.restoreFromTrash.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "未找到",
        status: 404,
        detail: "文章不在回收站",
        code: "NOT_FOUND",
      }),
    );
    renderPage("/studio/content?tab=trash");
    fireEvent.click(await screen.findByRole("button", { name: "恢复" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("文章不在回收站");
  });

  it("separates non-article trash rows instead of hiding them", async () => {
    mocked.listTrash.mockResolvedValue([
      trashItem({ objectId: "a1", objectType: "ARTICLE", title: "文章稿" }),
      trashItem({ objectId: "c1", objectType: "COLLECTION", title: null }),
    ]);
    renderPage("/studio/content?tab=trash");
    const others = await screen.findByTestId("trash-others");
    expect(others).toHaveTextContent("COLLECTION");
    // Only the article row is restorable.
    expect(screen.getAllByRole("button", { name: "恢复" })).toHaveLength(1);
  });

  it("shows an empty trash state", async () => {
    renderPage("/studio/content?tab=trash");
    expect(await screen.findByText("回收站是空的")).toBeInTheDocument();
  });

  it("keeps a readable minimum width on the title column", async () => {
    mocked.listMine.mockResolvedValue([article({ title: "Phase 3 样式完整测试", status: "PUBLISHED" })]);
    renderPage();
    const title = await screen.findByRole("columnheader", { name: "标题" });
    expect(title).toHaveClass("min-w-48");
    const cell = screen.getByRole("link", { name: "Phase 3 样式完整测试" }).closest("td");
    expect(cell).toHaveClass("min-w-48");
    expect(screen.getByRole("columnheader", { name: "状态" })).toHaveClass("whitespace-nowrap");
    expect(screen.getByRole("columnheader", { name: "更新时间" })).toHaveClass("whitespace-nowrap");
    expect(screen.getByRole("columnheader", { name: "操作" })).toHaveClass("whitespace-nowrap");
  });

  it("surfaces a trash load failure with a reload control", async () => {
    mocked.listTrash.mockRejectedValue(new Error("boom"));
    renderPage("/studio/content?tab=trash");
    expect(await screen.findByText("无法加载回收站")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重新加载" })).toBeInTheDocument();
  });
});

describe("ContentListPage — 此刻分支", () => {
  function momentView(over: Partial<MomentView> = {}): MomentView {
    return {
      id: "m-1",
      body: "一条此刻的正文",
      authorId: "u-1",
      createdAt: "2026-12-01T08:00:00Z",
      ...over,
    };
  }

  it("switches to the moment branch from the type chips", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("link", { name: "此刻" }));
    // The moments endpoint is hit on switch (lazy, same policy as trash).
    await waitFor(() => expect(mockedMoments.listMine).toHaveBeenCalledWith(MY_MOMENTS_LIMIT));
    expect(await screen.findByTestId("content-counters")).toHaveTextContent("已发布此刻");
  });

  it("opens the moment branch straight from ?type=moment", async () => {
    mockedMoments.listMine.mockResolvedValue([momentView({ id: "m-1", body: "车站的灯" })]);
    renderPage("/studio/content?type=moment");
    expect(await screen.findByText("车站的灯")).toBeInTheDocument();
    // 状态 Tab 是文章分支的状态机——此刻分支没有它。
    expect(screen.queryByRole("navigation", { name: "内容状态筛选" })).not.toBeInTheDocument();
    // 回收站端点只服务文章分支。
    expect(mocked.listTrash).not.toHaveBeenCalled();
  });

  it("renders moment rows with body, time and honest actions", async () => {
    mockedMoments.listMine.mockResolvedValue([
      momentView({ id: "m-1", body: "第一条" }),
      momentView({ id: "m-2", body: "第二条" }),
    ]);
    renderPage("/studio/content?type=moment");
    expect(await screen.findByText("第一条")).toBeInTheDocument();
    expect(screen.getByTestId("content-counters")).toHaveTextContent("2");
    expect(screen.getByRole("link", { name: "第一条" })).toHaveAttribute("href", "/moments/m-1");
    expect(screen.getAllByRole("link", { name: "查看" })[0]).toHaveAttribute("href", "/moments/m-1");
    // 新建入口指向发布表单所在地——此刻没有编辑器路由，不造假入口。
    expect(screen.getByRole("link", { name: "新建此刻" })).toHaveAttribute("href", "/moments");
  });

  it("moves a moment to trash and refetches", async () => {
    mockedMoments.listMine.mockResolvedValue([momentView({ id: "m-1" })]);
    mockedMoments.trash.mockResolvedValue(momentView({ id: "m-1" }));
    renderPage("/studio/content?type=moment");
    fireEvent.click(await screen.findByRole("button", { name: "移入回收站" }));
    await waitFor(() => expect(mockedMoments.trash).toHaveBeenCalledWith("m-1"));
    expect(mockedMoments.listMine).toHaveBeenCalledTimes(2);
  });

  it("surfaces a moment trash failure", async () => {
    mockedMoments.listMine.mockResolvedValue([momentView({ id: "m-1" })]);
    mockedMoments.trash.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "冲突",
        status: 409,
        detail: "此刻无法移入回收站",
        code: "CONFLICT",
      }),
    );
    renderPage("/studio/content?type=moment");
    fireEvent.click(await screen.findByRole("button", { name: "移入回收站" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("此刻无法移入回收站");
  });

  it("says the moment load failed instead of faking an empty list", async () => {
    mockedMoments.listMine.mockRejectedValue(new Error("boom"));
    renderPage("/studio/content?type=moment");
    expect(await screen.findByText("无法加载此刻")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重新加载" })).toBeInTheDocument();
  });

  it("searches moment bodies and states the miss honestly", async () => {
    mockedMoments.listMine.mockResolvedValue([
      momentView({ id: "m-1", body: "车站的灯比想象中暖" }),
      momentView({ id: "m-2", body: "录到一段很干净的雨声" }),
    ]);
    renderPage("/studio/content?type=moment");
    fireEvent.change(await screen.findByRole("searchbox", { name: "搜索此刻" }), {
      target: { value: "雨声" },
    });
    expect(screen.getByTestId("content-rows")).toHaveTextContent("录到一段很干净的雨声");
    expect(screen.getByTestId("content-rows")).not.toHaveTextContent("车站的灯");
    // 计数带是全量事实，不随搜索缩小。
    expect(screen.getByTestId("content-counters")).toHaveTextContent("2");
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索此刻" }), {
      target: { value: "不存在的词" },
    });
    expect(screen.getByText("没有匹配的此刻")).toBeInTheDocument();
    expect(screen.queryByTestId("content-rows")).not.toBeInTheDocument();
  });
});
