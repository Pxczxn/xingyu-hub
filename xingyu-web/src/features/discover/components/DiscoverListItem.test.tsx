import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ContentSummary } from "@/api/common.types";
import { DiscoverListItem } from "./DiscoverListItem";

/*
 * 发现列表行（2026-12-14 契约）。
 *
 * 这一行曾经是 `<div role="button">` 就地展开整篇正文；现在展开交给
 * `DiscoverReadingSheet`（有自己的测试），行本身只是一条**真链接**：
 * 普通左键就地打开阅读层，⌘/Ctrl/中键/右键交回浏览器（新标签、复制链接）。
 * 这里只钉行自己的契约，不再重复阅读层的断言。
 */

function item(overrides: Partial<ContentSummary> = {}): ContentSummary {
  return {
    id: "a1",
    title: "一篇文章",
    summary: "一段摘要",
    objectType: "ARTICLE",
    authorName: "作者",
    likeCount: 3,
    commentCount: 2,
    ...overrides,
  };
}

function renderRow(overrides: Partial<ContentSummary> = {}, showTypeBadge = true) {
  const onToggleExpand = vi.fn();
  render(
    <MemoryRouter>
      <DiscoverListItem
        item={item(overrides)}
        onToggleExpand={onToggleExpand}
        showTypeBadge={showTypeBadge}
      />
    </MemoryRouter>,
  );
  return { onToggleExpand };
}

describe("DiscoverListItem", () => {
  it("是链接：文章 / 星册 / 此刻各自指向自己的详情页", () => {
    const article = renderRow({ objectType: "ARTICLE", id: "a1" });
    expect(screen.getByRole("link", { name: /一篇文章/ })).toHaveAttribute(
      "href",
      "/articles/a1",
    );
    article.onToggleExpand.mockReset();

    /* 同一文档里再渲染会撞名，逐个卸载更清楚。 */
    document.body.innerHTML = "";

    renderRow({ objectType: "SERIES", id: "s1" });
    expect(screen.getByRole("link", { name: /一篇文章/ })).toHaveAttribute("href", "/series/s1");

    document.body.innerHTML = "";

    renderRow({ objectType: "MOMENT", id: "m1" });
    expect(screen.getByRole("link", { name: /一篇文章/ })).toHaveAttribute("href", "/moments/m1");
  });

  it("普通左键就地展开，不改地址栏", () => {
    const { onToggleExpand } = renderRow();

    fireEvent.click(screen.getByRole("link", { name: /一篇文章/ }), { button: 0 });

    expect(onToggleExpand).toHaveBeenCalledTimes(1);
  });

  it("带修饰键的点击交给浏览器（新标签 / 新窗口）", () => {
    const { onToggleExpand } = renderRow();
    const link = screen.getByRole("link", { name: /一篇文章/ });

    fireEvent.click(link, { button: 0, ctrlKey: true });
    fireEvent.click(link, { button: 0, metaKey: true });
    fireEvent.click(link, { button: 1 });

    expect(onToggleExpand).not.toHaveBeenCalled();
  });

  it("类型徽章可按页关闭，开启时用中文标签", () => {
    renderRow({ objectType: "MOMENT" });
    expect(screen.getByText("此刻")).toBeInTheDocument();

    document.body.innerHTML = "";

    renderRow({ objectType: "MOMENT" }, false);
    expect(screen.queryByText("此刻")).not.toBeInTheDocument();
  });

  it("0 赞 / 0 评论不占位，有互动才显示", () => {
    renderRow({ likeCount: 0, commentCount: 0 });
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.queryByText("赞")).not.toBeInTheDocument();

    document.body.innerHTML = "";

    renderRow({ likeCount: 7, commentCount: 4 });
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("阅读分钟数与已收藏标记只在有值时出现", () => {
    renderRow({ readMinutes: 6, bookmarked: true });

    expect(screen.getByText("6 分钟")).toBeInTheDocument();
    expect(screen.getByTitle("已收藏")).toBeInTheDocument();
  });
});
