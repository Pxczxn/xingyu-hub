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
import { RulesPage } from "./pages/RulesPage";

vi.mock("@/api/guide/guide.api", () => ({
  COMMUNITY_RULES_SLUG: "community-rules",
  guideApi: { list: vi.fn(), getBySlug: vi.fn(), getCommunityRules: vi.fn() },
}));

const mocked = vi.mocked(guideApi);

const RULES = {
  id: "g2",
  slug: "community-rules",
  title: "社区公约",
  body: "请尊重他人、文明交流，不发布违法违规内容。举报与申诉可在「我的举报」与「我的申诉」中查看与跟进。",
  publishedAt: "2026-09-18T20:33:57Z",
};

function unavailable(): ApiError {
  return new ApiError({
    type: "about:blank",
    title: "资源不存在",
    status: 404,
    detail: "资源不存在",
    code: "NOT_FOUND",
  });
}

function renderRules() {
  return render(
    <MemoryRouter initialEntries={["/rules"]}>
      <Routes>
        <Route path="/rules" element={<RulesPage />} />
        <Route path="/guide" element={<p>指南目录</p>} />
        <Route path="/guide/creating" element={<p>创作与星系</p>} />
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
  mocked.list.mockResolvedValue([RULES]);
});

describe("RulesPage", () => {
  it("renders community-rules title and body without a fake chapter index", async () => {
    mocked.getCommunityRules.mockResolvedValue(RULES);
    renderRules();

    expect(await screen.findByRole("heading", { name: "社区公约" })).toBeInTheDocument();
    expect(screen.getByText(RULES.body)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "指南" })).toHaveAttribute("href", "/guide");
    expect(
      await within(screen.getByRole("navigation", { name: "星语指南" })).findByRole("link", {
        name: "社区公约",
      }),
    ).toHaveAttribute("href", "/rules");

    expect(screen.queryByText("总则")).not.toBeInTheDocument();
    expect(screen.queryByText("账号与行为规范")).not.toBeInTheDocument();
    expect(screen.queryByText("内容规范")).not.toBeInTheDocument();
    expect(screen.queryByText("互动规范")).not.toBeInTheDocument();
    expect(screen.queryByText("违规处理")).not.toBeInTheDocument();
    expect(screen.queryByText("附则")).not.toBeInTheDocument();
    expect(screen.queryByText("提交举报")).not.toBeInTheDocument();
    expect(screen.queryByText("提交申诉")).not.toBeInTheDocument();
  });

  it("shows unavailable when community-rules cannot be loaded", async () => {
    mocked.getCommunityRules.mockRejectedValue(unavailable());
    renderRules();
    expect(await screen.findByText("社区规则暂不可用")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "查看星语指南" })).toHaveAttribute("href", "/guide");
  });

  it("uses the guide docs chrome and the article reading paper", async () => {
    mocked.getCommunityRules.mockResolvedValue(RULES);
    renderRules();

    const title = await screen.findByRole("heading", { name: "社区公约" });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("navigation", { name: "星语指南" })).toBeInTheDocument();
    expect(document.querySelector("[data-guide-frame]")?.className).toContain(
      "xl:grid-cols-[220px_minmax(0,46rem)_200px]",
    );

    expect(screen.queryByText("关于这份内容")).not.toBeInTheDocument();
    expect(screen.queryByText("字数")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "阅读进度" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "减小字号" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "阅读设置" }).length).toBeGreaterThan(0);

    const paper = title.closest(".rounded-card")?.className ?? "";
    expect(paper).toContain("px-3");
    expect(paper).toContain("max-md:-mx-4");
    expect(paper).toContain("min-[1024px]:px-14");
    expect(document.querySelector('[data-testid="generated-series-cover"]')).toBeNull();
  });

  it("indexes markdown headings and merges numbered lines into a real list", async () => {
    mocked.getCommunityRules.mockResolvedValue({
      ...RULES,
      blocks: [
        { type: "heading", text: "总则", id: "rules-heading-0", level: 2 },
        { type: "paragraph", text: "1. 尊重他人\n2. 不发布违法违规内容", level: 0 },
      ],
    });
    renderRules();

    const outline = await screen.findByRole("navigation", { name: "指南目录" });
    expect(screen.getAllByRole("button", { name: "目录" }).length).toBeGreaterThan(0);
    expect(within(outline).getByRole("link", { name: "总则" })).toHaveAttribute(
      "href",
      "#article-h-0",
    );
    expect(document.querySelector(".article-body ol")).not.toBeNull();
    expect(screen.getByText("不发布违法违规内容").closest("li")).not.toBeNull();
    expect(screen.queryByText("2. 不发布违法违规内容")).not.toBeInTheDocument();
  });

  it("renders fenced code, a blockquote and a nested list", async () => {
    mocked.getCommunityRules.mockResolvedValue({
      ...RULES,
      blocks: [
        { type: "code", text: "line one\n  indented", lang: "text", level: 0 },
        { type: "quote", text: "请尊重他人", level: 0 },
        { type: "paragraph", text: "- 父项\n  - 子项", level: 0 },
      ],
    });
    renderRules();

    expect(await screen.findByRole("heading", { name: "社区公约" })).toBeInTheDocument();
    const body = document.querySelector(".article-body");
    expect(body?.querySelector("pre > code")?.textContent).toContain("line one");
    expect(body?.querySelector("pre > code")?.textContent).toContain("indented");
    expect(body?.querySelector("blockquote")?.textContent).toContain("请尊重他人");
    const parent = screen.getByText("父项").closest("li");
    expect(parent?.querySelector("ul")).not.toBeNull();
    expect(parent?.querySelector("li")?.textContent).toBe("子项");
  });

  it("applies article reading settings to the body", async () => {
    mocked.getCommunityRules.mockResolvedValue({
      ...RULES,
      blocks: [
        { type: "heading", text: "总则", id: "rules-heading-0", level: 2 },
        { type: "paragraph", text: "先读这一段。", level: 0 },
      ],
    });
    const { container } = renderRules();

    await screen.findByRole("heading", { level: 2, name: "总则" });
    fireEvent.click(screen.getAllByRole("button", { name: "阅读设置" })[0]!);
    const panel = await screen.findByRole("dialog", { name: "阅读设置" });
    fireEvent.click(within(panel).getByRole("button", { name: "增大字号" }));
    fireEvent.click(within(panel).getByRole("button", { name: "宽" }));

    const column = container.querySelector(".article-body")?.parentElement as HTMLElement | null;
    expect(column?.className).toContain("[&_.article-body_h2]:text-[1.5556em]");
    expect(column?.style.getPropertyValue("--reading-body-size")).toBe("20px");
    expect(column?.style.getPropertyValue("--reader-line-height")).toBe("2");
  });
});
