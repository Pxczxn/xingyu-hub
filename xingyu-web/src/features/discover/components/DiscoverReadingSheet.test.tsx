import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiscoverReadingSheet } from "./DiscoverReadingSheet";

const mocks = vi.hoisted(() => ({
  getArticle: vi.fn(),
  getComments: vi.fn(),
  getCommentPreview: vi.fn(),
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: () => ({ isAuthenticated: false }),
}));

vi.mock("@/api/articles/articles.api", () => ({
  articlesApi: { getArticle: mocks.getArticle },
}));

vi.mock("@/api/interactions/interactions.api", () => ({
  interactionsApi: {
    getComments: mocks.getComments,
    getCommentPreview: mocks.getCommentPreview,
  },
}));

describe("DiscoverReadingSheet", () => {
  beforeEach(() => {
    mocks.getArticle.mockResolvedValue({
      id: "article",
      title: "Phase 3 样式完整测试文章",
      body: "## 代码块测试\n\n正文一段。\n\n## JavaScript 代码块\n\n代码。",
    });
    mocks.getCommentPreview.mockResolvedValue([]);
    mocks.getComments.mockResolvedValue([]);
  });

  it("places the article body left of the outline in the reader grid", async () => {
    render(
      <MemoryRouter>
        <DiscoverReadingSheet
          open
          onOpenChange={() => undefined}
          item={{
            id: "article",
            title: "Phase 3 样式完整测试文章",
            objectType: "ARTICLE",
          }}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByText("正文一段。")).toBeInTheDocument();
    const reader = document.querySelector(".discover-reading-sheet .discover-reader");
    expect(reader).not.toBeNull();
    const body = screen.getByRole("region", { name: "正文预览" });
    const directory = screen.getByRole("navigation", { name: "文章目录" });
    expect(reader).toContainElement(body);
    expect(reader).toContainElement(directory);
    expect(within(directory).getByRole("link", { name: "代码块测试" })).toBeInTheDocument();
    expect(
      body.compareDocumentPosition(directory) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    const cta = document.querySelector(".discover-sheet-cta");
    expect(cta).not.toBeNull();
    expect(cta).toHaveAttribute("href", "/articles/article#comments-heading");
    expect(document.querySelector(".discover-sheet-comments")).toBeNull();
    const detail = screen.getByRole("link", { name: "查看详情" });
    /*
     * 详情是明确的主操作控件：现在用主色按钮（`bg-primary`），此前是有边框的
     * 幽灵按钮。断言只要求「看起来是可点的控件」而不是一行文字链接。
     */
    expect(detail.className).toMatch(/(bg-primary|border)/);
    expect(detail.className).not.toContain("hover:underline");
    expect(detail).not.toHaveTextContent("→");
  });

  it("shows a three-comment excerpt and one hand-off row when comments exist", async () => {
    mocks.getCommentPreview.mockResolvedValue([
      {
        id: "c1",
        authorId: "u1",
        authorUsername: "alice",
        body: "最近一条评论正文",
        createdAt: "2026-11-26T02:00:00Z",
      },
      {
        id: "c2",
        authorId: "u2",
        body: "第二条评论正文",
        createdAt: "2026-11-25T02:00:00Z",
      },
    ]);

    render(
      <MemoryRouter>
        <DiscoverReadingSheet
          open
          onOpenChange={() => undefined}
          item={{
            id: "article",
            title: "Phase 3 样式完整测试文章",
            objectType: "ARTICLE",
            commentCount: 12,
          }}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByText("最近一条评论正文")).toBeInTheDocument();
    expect(screen.getByText("第二条评论正文")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "评论" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "alice" })).toHaveAttribute("href", "/u/alice");
    // The card CTA is replaced by the excerpt, not stacked under it.
    expect(document.querySelector(".discover-sheet-cta")).toBeNull();
    const more = document.querySelector(".discover-sheet-more");
    expect(more).not.toBeNull();
    expect(more).toHaveAttribute("href", "/articles/article#comments-heading");
    expect(more).toHaveTextContent("查看全部 12 条");
  });
});
