import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { guideApi } from "@/api/guide/guide.api";
import { ApiError } from "@/api/client";
import {
  READER_DEFAULT_FONT_SIZE,
  READER_DEFAULT_LINE_HEIGHT,
  setReaderPreferences,
} from "@/lib/reader-preferences";
import { GuideIndexPage } from "./pages/GuideIndexPage";
import { GuideDetailPage } from "./pages/GuideDetailPage";

vi.mock("@/api/guide/guide.api", () => ({
  COMMUNITY_RULES_SLUG: "community-rules",
  guideApi: { list: vi.fn(), getBySlug: vi.fn(), getCommunityRules: vi.fn() },
}));

const mocked = vi.mocked(guideApi);

const PAGE = {
  id: "g1",
  slug: "getting-started",
  title: "初识星语 · 阅读指南",
  body: "星语社区是一个以阅读与创作为核心的内容社区。",
  publishedAt: "2026-09-18T20:33:57Z",
};

const CREATING = {
  id: "g3",
  slug: "creating",
  title: "创作与星系",
  body: "创作、星系和日常操作，都用普通、准确的中文。",
  publishedAt: "2026-11-29T00:00:00Z",
};

const RULES_PAGE = {
  id: "g2",
  slug: "community-rules",
  title: "社区公约",
  body: "请尊重他人、文明交流。",
  publishedAt: "2026-09-18T20:33:57Z",
};

const CATALOG = [PAGE, CREATING, RULES_PAGE];

function notFound(): ApiError {
  return new ApiError({
    type: "about:blank",
    title: "资源不存在",
    status: 404,
    detail: "资源不存在",
    code: "NOT_FOUND",
  });
}

function renderIndex() {
  return render(
    <MemoryRouter initialEntries={["/guide"]}>
      <Routes>
        <Route path="/guide" element={<GuideIndexPage />} />
        <Route path="/guide/:slug" element={<GuideDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderDetail(slug: string) {
  return render(
    <MemoryRouter initialEntries={[`/guide/${slug}`]}>
      <Routes>
        <Route path="/guide" element={<GuideIndexPage />} />
        <Route path="/guide/:slug" element={<GuideDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  setReaderPreferences({
    fontSize: READER_DEFAULT_FONT_SIZE,
    lineHeight: READER_DEFAULT_LINE_HEIGHT,
  });
  vi.clearAllMocks();
  mocked.list.mockResolvedValue(CATALOG);
});

describe("GuideIndexPage", () => {
  it("shows loading while the catalog request is in flight", () => {
    mocked.list.mockReturnValue(new Promise(() => {}));
    renderIndex();
    expect(screen.getByTestId("page-state-loading")).toBeInTheDocument();
  });

  it("shows empty when the catalog is an empty array", async () => {
    mocked.list.mockResolvedValue([]);
    renderIndex();
    expect(await screen.findByTestId("page-state-empty")).toBeInTheDocument();
  });

  it("renders titles without a summary and opens the slug page", async () => {
    mocked.list.mockResolvedValue([PAGE]);
    mocked.getBySlug.mockResolvedValue(PAGE);
    renderIndex();

    const overview = await screen.findByTestId("guide-overview");
    const link = within(overview).getByRole("link", { name: /初识星语 · 阅读指南/ });
    expect(link).toHaveAttribute("href", "/guide/getting-started");
    expect(within(overview).getByText(PAGE.body)).toBeInTheDocument();
    expect(screen.queryByText("查看该指南的完整说明。")).not.toBeInTheDocument();
    expect(screen.queryByText("从感兴趣的内容开始。")).not.toBeInTheDocument();

    fireEvent.click(link);
    expect(mocked.getBySlug).toHaveBeenCalledWith("getting-started");
    expect(await screen.findByRole("heading", { name: "初识星语 · 阅读指南" })).toBeInTheDocument();
  });

  it("shows an error state when the catalog fails", async () => {
    mocked.list.mockRejectedValue(notFound());
    renderIndex();
    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();
  });

  it("exposes one clearly described rules entry through the canonical rules route", async () => {
    mocked.list.mockResolvedValue([PAGE, RULES_PAGE]);
    renderIndex();

    const overview = await screen.findByTestId("guide-overview");
    const rulesLink = within(overview).getByRole("link", { name: /社区公约/ });
    expect(rulesLink).toHaveAttribute("href", "/rules");
    expect(within(overview).getByText(RULES_PAGE.body)).toBeInTheDocument();
    expect(document.querySelector('a[href="/guide/community-rules"]')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "星语指南" })).getByRole("link", {
        name: "社区公约",
      }),
    ).toHaveAttribute("href", "/rules");
  });

  it("lists creating beside getting-started and keeps rules on /rules", async () => {
    mocked.list.mockResolvedValue([PAGE, CREATING, RULES_PAGE]);
    renderIndex();
    const overview = await screen.findByTestId("guide-overview");
    expect(within(overview).getByRole("link", { name: /初识星语 · 阅读指南/ })).toHaveAttribute(
      "href",
      "/guide/getting-started",
    );
    expect(within(overview).getByRole("link", { name: /创作与星系/ })).toHaveAttribute(
      "href",
      "/guide/creating",
    );
    expect(within(overview).getByRole("link", { name: /社区公约/ })).toHaveAttribute("href", "/rules");
  });

  it("puts a newly published page into the catalog rail", async () => {
    const extra = {
      id: "g9",
      slug: "moderation",
      title: "治理说明",
      body: "如何举报与跟进。",
      publishedAt: "2026-11-29T00:00:00Z",
    };
    mocked.list.mockResolvedValue([...CATALOG, extra]);
    renderIndex();
    const nav = await screen.findByRole("navigation", { name: "星语指南" });
    expect(within(nav).getByRole("link", { name: "治理说明" })).toHaveAttribute(
      "href",
      "/guide/moderation",
    );
  });

  it("shares the docs grid with a detail page so the catalog rail does not jump", async () => {
    mocked.list.mockResolvedValue([PAGE]);
    mocked.getBySlug.mockResolvedValue(PAGE);
    const index = renderIndex();
    await screen.findByTestId("guide-overview");
    const indexFrame = index.container.querySelector("[data-guide-frame]")?.className ?? "";
    index.unmount();

    const detail = renderDetail("getting-started");
    await screen.findByRole("heading", { name: PAGE.title });
    expect(detail.container.querySelector("[data-guide-frame]")?.className).toBe(indexFrame);
    expect(indexFrame).toContain("xl:grid-cols-[220px_minmax(0,46rem)_200px]");
    expect(indexFrame).not.toContain("xl:justify-center");
  });
});

describe("GuideDetailPage", () => {
  it("renders the body as plain text and links back to the catalog", async () => {
    mocked.getBySlug.mockResolvedValue(PAGE);
    renderDetail("getting-started");
    const title = await screen.findByRole("heading", { name: PAGE.title });
    expect(title).toBeInTheDocument();
    expect(title.closest(".rounded-card")).toBeNull();
    expect(screen.getByText(PAGE.body)).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "星语指南" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "指南" })).toHaveAttribute("href", "/guide");
    expect(screen.getByRole("link", { name: /下一篇/ })).toHaveAttribute("href", "/guide/creating");
    expect(screen.queryByRole("link", { name: "返回指南目录" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "返回指南列表" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /联系支持/ })).not.toBeInTheDocument();
  });

  it("renders numbered lines as a list inside the reading column", async () => {
    mocked.getBySlug.mockResolvedValue({
      ...PAGE,
      body: "星语社区是一个以阅读与创作为核心的内容社区。\n\n1. 注册并完善个人资料\n2. 在发现页浏览内容\n3. 进入创作工作台发布文章或星册\n4. 关注感兴趣的创作者",
    });
    renderDetail("getting-started");

    const body = await screen.findByText("星语社区是一个以阅读与创作为核心的内容社区。");
    const article = body.closest(".article-body");
    expect(article).not.toBeNull();
    expect(article?.querySelector("ol")).not.toBeNull();
    expect(screen.getByText("关注感兴趣的创作者").closest("ol")).not.toBeNull();
    expect(screen.queryByRole("navigation", { name: "步骤" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "指南目录" })).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "阅读进度" })).not.toBeInTheDocument();
    expect(screen.queryByText("星语官方")).not.toBeInTheDocument();
    expect(screen.queryByText(/本文共/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "目录" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "阅读设置" }).length).toBeGreaterThan(0);

    const title = screen.getByRole("heading", { name: PAGE.title });
    expect(title.className).toContain("text-h1");
    expect(article?.closest("article")).toBe(title.closest("article"));
    expect(screen.getByRole("navigation", { name: "相邻指南" }).closest("article")).toBe(
      title.closest("article"),
    );
  });

  it("indexes a long guide by its headings and keeps numbered lines in the body", async () => {
    mocked.getBySlug.mockResolvedValue({
      ...PAGE,
      body: "## 从这里开始\n\n先完善资料，再去发现页。\n\n## 接着创作\n\n1. 打开创作工作台\n2. 发布文章或星册",
    });
    renderDetail("getting-started");

    expect(await screen.findByRole("heading", { level: 2, name: "从这里开始" })).toHaveAttribute(
      "id",
      "article-h-0",
    );
    const outline = await screen.findByRole("navigation", { name: "指南目录" });
    const compactTriggers = screen.getAllByRole("button", { name: "目录" });
    expect(compactTriggers.length).toBeGreaterThan(0);
    expect(compactTriggers[0]?.closest(".article-body")).toBeNull();
    expect(within(outline).getByRole("link", { name: "从这里开始" })).toHaveAttribute(
      "href",
      "#article-h-0",
    );
    expect(within(outline).getByRole("link", { name: "接着创作" })).toHaveAttribute(
      "href",
      "#article-h-1",
    );
    expect(within(outline).queryByText("打开创作工作台")).not.toBeInTheDocument();
    expect(document.querySelector(".article-body ol")).not.toBeNull();
    expect(screen.queryByRole("navigation", { name: "步骤" })).not.toBeInTheDocument();
    expect(outline.closest(".article-body")).toBeNull();
    expect(outline.closest('[data-guide-track="outline"]')).not.toBeNull();
  });

  it("shows a missing-guide state for 404", async () => {
    mocked.getBySlug.mockRejectedValue(notFound());
    renderDetail("__missing__");
    expect(await screen.findByText("指南不存在或未发布")).toBeInTheDocument();
  });

  it("uses the router param as-is and does not double-decode the slug", async () => {
    mocked.getBySlug.mockRejectedValue(notFound());
    // One URL decode of %2520 is "%20". A second decodeURIComponent would yield a space.
    renderDetail("foo%2520bar");

    expect(await screen.findByText("指南不存在或未发布")).toBeInTheDocument();
    expect(mocked.getBySlug).toHaveBeenCalledWith("foo%20bar");
    expect(mocked.getBySlug).not.toHaveBeenCalledWith("foo bar");
  });

  it("does not throw when the slug contains a malformed percent sequence", async () => {
    mocked.getBySlug.mockRejectedValue(notFound());

    expect(() => renderDetail("%E0%A4%A")).not.toThrow();
    expect(await screen.findByText("指南不存在或未发布")).toBeInTheDocument();
  });

  it("applies the reading settings to the real body", async () => {
    mocked.getBySlug.mockResolvedValue(PAGE);
    const { container } = renderDetail("getting-started");

    await screen.findByText(PAGE.body);

    fireEvent.click(screen.getAllByRole("button", { name: "阅读设置" })[0]!);
    const panel = await screen.findByRole("dialog", { name: "阅读设置" });
    fireEvent.click(within(panel).getByRole("button", { name: "增大字号" }));
    fireEvent.click(within(panel).getByRole("button", { name: "宽" }));

    const column = container.querySelector(".article-body")?.parentElement as HTMLElement | null;
    expect(column?.className).toContain("[&_.article-body_h2]:text-[1.5556em]");
    expect(column?.style.getPropertyValue("--reading-body-size")).toBe("20px");
    expect(column?.style.getPropertyValue("--reader-line-height")).toBe("2");

    fireEvent.click(within(panel).getByRole("button", { name: "标准" }));
    expect(column?.style.getPropertyValue("--reader-line-height")).toBe("1.9");
    expect(column?.style.getPropertyValue("--reading-body-size")).toBe("20px");
  });

  it("renders markdown emphasis as strong", async () => {
    mocked.getBySlug.mockResolvedValue({
      ...PAGE,
      body: "请记住 **星友** 这个称呼。",
    });
    renderDetail("getting-started");
    const mark = await screen.findByText("星友");
    expect(mark.tagName).toBe("STRONG");
    expect(screen.queryByText(/\*\*星友\*\*/)).not.toBeInTheDocument();
  });

  it("renders fenced code, blockquotes and nested lists as real DOM", async () => {
    mocked.getBySlug.mockResolvedValue({
      ...PAGE,
      body: "导语。\n\n```text\nline one\n  indented\n<>\"&\n```\n\n> 引用正文\n\n- 父项\n  - 子项\n- 同级",
    });
    renderDetail("getting-started");

    const body = await screen.findByText("导语。");
    const article = body.closest(".article-body");
    expect(article).not.toBeNull();
    const code = article?.querySelector("pre > code");
    expect(code?.textContent).toContain("line one");
    expect(code?.textContent).toContain("indented");
    const css = readFileSync(resolve("src/styles/globals.css"), "utf8");
    const articlePre = css.match(/(?:^|\n)[ \t]*\.article-body pre \{([\s\S]*?)\n[ \t]*\}/);
    expect(articlePre?.[1]).toContain("overflow-x-auto");
    expect(articlePre?.[1]).toContain("max-width: 100%");
    const quote = article?.querySelector("blockquote");
    expect(quote?.textContent).toContain("引用正文");
    expect(quote?.textContent).not.toContain(">");
    const parent = screen.getByText("父项").closest("li");
    expect(parent?.querySelector("ul")).not.toBeNull();
    expect(parent?.querySelector("li")?.textContent).toBe("子项");
    expect(screen.getByText("同级").closest("ul")).toBe(screen.getByText("父项").closest("ul"));
  });
});
