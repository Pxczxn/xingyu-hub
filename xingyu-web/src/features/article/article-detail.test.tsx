import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { articlesApi } from "@/api/articles/articles.api";
import { ApiError } from "@/api/client";
import { AuthProvider } from "@/features/auth/auth.store";
import {
  READER_DEFAULT_FONT_SIZE,
  READER_DEFAULT_LINE_HEIGHT,
  setReaderPreferences,
} from "@/lib/reader-preferences";
import { ArticleDetailPage } from "./pages/ArticleDetailPage";

/* Article detail tests: success / 404 / error / legacy Markdown rendering. */

vi.mock("@/api/articles/articles.api", () => ({
  articlesApi: { getArticle: vi.fn() },
}));

vi.mock("@/api/interactions/interactions.api", () => ({
  interactionsApi: {
    getLikeStatus: vi.fn(async () => ({ liked: false })),
    getLikeCount: vi.fn(async () => ({ count: 0 })),
    like: vi.fn(),
    unlike: vi.fn(),
    getComments: vi.fn(async () => []),
    getCommentPreview: vi.fn(async () => []),
    createComment: vi.fn(),
  },
}));

/* The detail page now ends with 「继续阅读」, which asks the public series and
   topic endpoints for neighbours. Un-mocked, those calls escape to the network
   from jsdom (ECONNREFUSED :3000) — silent in the UI, but a real request from a
   unit test. Stub them here; the block's own behaviour is covered by
   `article-continue-reading.test.tsx`. */
vi.mock("@/api/series/series.api", () => ({
  seriesApi: {
    getPublicById: vi.fn(async () => {
      throw new Error("no series in this test");
    }),
  },
}));

vi.mock("@/api/topics/topics.api", () => ({
  topicsApi: { getTopicContent: vi.fn(async () => []) },
}));

vi.mock("@/api/auth/auth.api", () => ({
  authApi: {
    getMe: vi.fn(async () => ({ email: "a@b.c", emailVerified: true })),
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

const mocked = vi.mocked(articlesApi);

function renderAt(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/articles/${id}`]}>
      <AuthProvider>
        <Routes>
          <Route path="/articles/:articleId" element={<ArticleDetailPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const ARTICLE = {
  id: "a1",
  title: "真实文章标题",
  summary: "摘要",
  body: "## 二级标题\n\n段落 **粗体** 与 [链接](https://example.com)\n\n```js\nconst a = 1;\n```",
  slug: null,
  visibility: "PUBLIC",
  spaceSlug: "default",
  ownerUsername: "pxczxn",
  ownerDisplayName: "pxczxn",
  publishedAt: "2026-09-09T16:29:00Z",
  seriesContexts: [],
  owner: false,
};

beforeEach(() => {
  localStorage.clear();
  /* The reading settings are a device-level store now (`lib/reader-preferences`),
     so a test that moves the ladder would leak into the next one. Reset to the
     defaults instead of assuming order. */
  setReaderPreferences({
    fontSize: READER_DEFAULT_FONT_SIZE,
    lineHeight: READER_DEFAULT_LINE_HEIGHT,
  });
  vi.clearAllMocks();
});

describe("article detail", () => {
  it("renders the article with title, author and metadata", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    renderAt("a1");

    const title = await screen.findByRole("heading", { name: "真实文章标题" });
    expect(title.className).toContain("text-h1");
    /*
     * The head is one paper card: title, summary and the reading facts share the
     * same white sheet instead of floating on the page background. Asserting the
     * card's padding utilities pinned a layout that has since been retuned twice,
     * so the contract now reads as "these three facts live together".
     */
    const paper = title.closest(".rounded-card");
    expect(paper).not.toBeNull();
    expect(within(paper as HTMLElement).getByText("摘要")).toBeInTheDocument();
    expect(screen.getByText("摘要").className).toContain("text-base");
    expect(within(paper as HTMLElement).getByText(/约 \d+ 字/)).toBeInTheDocument();
    expect(within(paper as HTMLElement).getByText(/预计阅读 \d+ 分钟/)).toBeInTheDocument();
    /* 作者在头部元信息里一处、右轨名片里一处，都指向同一主页。 */
    const authorLinks = screen.getAllByRole("link", { name: /pxczxn/ });
    expect(authorLinks.length).toBeGreaterThan(0);
    for (const link of authorLinks) expect(link).toHaveAttribute("href", "/u/pxczxn");
  });

  it("renders legacy Markdown body (headings, bold, links, code)", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    const { container } = renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    // Markdown → HTML via the migrated remark/rehype pipeline.
    // Scope to the rendered body so header links don't interfere.
    const body = container.querySelector(".article-body");
    expect(body).not.toBeNull();
    expect(body?.querySelector("h2")?.textContent).toBe("二级标题");
    expect(body?.querySelector("strong")?.textContent).toBe("粗体");
    expect(body?.querySelector("a")?.getAttribute("href")).toBe("https://example.com");
    expect(body?.querySelector("pre code")?.textContent).toContain("const a = 1;");
  });

  it("gives quotes, images and captions their reading-surface chrome", () => {
    const css = readFileSync(resolve("src/styles/globals.css"), "utf8");
    expect(css).toContain("border-l-[3px] border-accent bg-muted/30 px-4 py-3");
    expect(css).toContain("mx-auto block h-auto max-w-full rounded-lg border border-border/50");
    expect(css).toContain(".article-body figcaption");
    expect(css).toContain("text-center text-meta leading-5 text-muted-foreground");
    const paragraphRule = css.match(/\.article-body p \{([^}]+)\}/)?.[1] ?? "";
    expect(paragraphRule).toMatch(/line-height:\s*inherit/);
    expect(paragraphRule).not.toMatch(/leading-\[1\.85\]/);
  });

  it("does not render an empty series context", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });
    expect(screen.queryByText("收录于")).not.toBeInTheDocument();
  });

  it("renders every active series context with its position", async () => {
    mocked.getArticle.mockResolvedValue({
      ...ARTICLE,
      seriesContexts: [
        { id: "series-b", slug: "backend", title: "后端工程入门", position: 1 },
        { id: "series-c", slug: "craft", title: "工程实践手记", position: 3 },
      ],
    });
    renderAt("a1");

    expect(await screen.findByText("收录于星册")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "后端工程入门 · 第 1 章" })).toHaveAttribute(
      "href",
      "/series/series-b",
    );
    expect(screen.getByRole("link", { name: "工程实践手记 · 第 3 章" })).toHaveAttribute(
      "href",
      "/series/series-c",
    );
    expect(screen.getByRole("heading", { name: "真实文章标题" })).toBeInTheDocument();
  });

  it("shows a not-found state on 404", async () => {
    mocked.getArticle.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "资源不存在",
        status: 404,
        detail: "资源不存在",
        code: "NOT_FOUND",
      }),
    );
    renderAt("missing");

    await waitFor(() => expect(screen.getByText("文章不存在或未公开")).toBeInTheDocument());
  });

  it("shows an error state on a server failure", async () => {
    mocked.getArticle.mockRejectedValue(new Error("500"));
    renderAt("a1");

    await waitFor(() => expect(screen.getByTestId("page-state-error")).toBeInTheDocument());
  });

  /*
   * Batch 13 — one long-form type baseline for every reading surface.
   *
   * The article page ran 15px / 2.1333 while the series reader defaulted to
   * 18px / 1.85, so the same text read as two different products. The shared
   * scale now lives on `.article-body` in globals.css, which both surfaces
   * inherit; these two assertions pin the article side of the column contract.
   *
   * The column width is the part jsdom CAN pin. `ch` resolves against the
   * element's OWN font-size, so `max-w-[68ch]` measured 638px on the page's
   * 16px ancestor but 717.8px inside the reader's 18px column — "the same"
   * 68ch held 42 glyphs in one place and 39 in the other. Both surfaces now
   * read their width from `--reading-measure`, an absolute length equal to
   * 68ch at the shared 18px body.
   */
  it("caps the body and its column at the shared reading measure", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    const { container } = renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    // The column wrapper and the body it holds must agree on the measure; the
    // main track is what actually caps the body's width.
    const column = container.querySelector(".article-body")?.parentElement;
    expect(column?.className).toContain("max-w-[var(--reading-measure)]");
    /*
     * 2026-12-14：文章页不再借 `ReaderFrame` 的三轨，改为自己的两栏
     * （xl 起 `248px + 正文测度`，右轨撤销后评论跟在正文之后）。
     * 断言换成两个可观察的事实：正文不在辅助轨里，且辅助轨确实存在。
     */
    expect(container.querySelectorAll("[data-reader-track]")).toHaveLength(0);
    const rail = screen.getByRole("complementary", { name: "作者与继续阅读" });
    expect(rail.contains(container.querySelector(".article-body"))).toBe(false);
    expect(container.querySelector(".article-body")).not.toBeNull();
    // A literal `68ch` here would silently reintroduce the 16px-vs-18px split.
    expect(container.querySelector('[class*="68ch"]')).toBeNull();
  });

  /*
   * 用户 2026-11-10 修正：栏必须永远有内容，不能出现空栏。目录/进度/工具搬到
   * 左轨以后，这条不变量跟着搬家：没有 h2/h3 时不画目录卡，也不留空壳。
   */
  it("keeps the rail useful when the article has no outline", async () => {
    mocked.getArticle.mockResolvedValue({
      ...ARTICLE,
      body: "只有一段正文。\n\n第二段。",
    });
    const { container } = renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    /* 段落数不再是左轨的一条统计；元信息行只报字数与预计阅读时长。 */
    expect(screen.getByText(/约 \d+ 字/)).toBeInTheDocument();
    /* The rail no longer carries 阅读进度 or the A−/A+ block; it keeps ONE
       settings trigger, because ≥1440 is exactly the band where the compact
       cluster is `min-[1440px]:hidden` — without it the desktop has no font
       control at all. */
    expect(screen.getAllByRole("button", { name: "阅读设置" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("progressbar", { name: "阅读进度" })).not.toBeInTheDocument();
    /* 没有目录时不画目录卡，轨道仍然由作者卡与出口填满。 */
    const rail = screen.getByRole("complementary", { name: "作者与继续阅读" });
    expect(within(rail).queryByRole("heading", { name: "目录" })).not.toBeInTheDocument();
    expect(within(rail).getByRole("heading", { name: "继续阅读" })).toBeInTheDocument();
    expect(within(rail).getByRole("link", { name: /pxczxn/ })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-reader-track]")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "目录" })).not.toBeInTheDocument();
  });

  /*
   * 2026-12-14：评论**只有一处**，且在所有宽度都在正文之后。
   *
   * 此前 ≥1440 时评论被搬进 300px 右轨（`variant="rail"`），<1440 才落正文
   * 末尾——同一段讨论两个位置，窄栏里长对话读不成行。现在统一跟在正文后：
   * 一个 `#comments-heading` 锚点（发现页浮层跳过来不会落空），一次请求。
   */
  it("keeps one comment thread after the article at every width", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
      const matches = query === "(min-width: 1440px)";
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as unknown as MediaQueryList;
    });

    const { container } = renderAt("a1");
    await screen.findByRole("heading", { name: "真实文章标题" });

    await waitFor(() =>
      expect(container.querySelector("[data-comments-section]")).not.toBeNull(),
    );
    expect(container.querySelectorAll("[data-comments-section]")).toHaveLength(1);
    /* 不再有右轨评论（宽屏也一样）。 */
    expect(container.querySelector('[data-reader-track="right"] [data-comments-section]')).toBeNull();
    /* 正文卡之后、不是卡内 footer 的位置。 */
    expect(container.querySelector("footer [data-comments-section]")).toBeNull();
    expect(container.querySelector("[data-comments-section] #comments-heading")).not.toBeNull();

    vi.mocked(window.matchMedia).mockRestore();
  });

  it("keeps the comment thread at the end of the body below 1440", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    const { container } = renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    expect(container.querySelectorAll("[data-comments-section]")).toHaveLength(1);
    expect(container.querySelector('[data-reader-track="right"] [data-comments-section]')).toBeNull();
  });

  it("exposes a compact table-of-contents entry that opens the same outline", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    /* 2026-12-14：窄屏目录入口只剩工具栏这一处（页首那份撤销，窄屏没有第二份
       重复入口），它打开的是同一份目录。 */
    const triggers = screen.getAllByRole("button", { name: "目录" });
    expect(triggers).toHaveLength(1);
    expect(triggers[0]?.closest(".article-body")).toBeNull();

    /* 宽屏目录在右轨的「作者与继续阅读」里，和弹窗读的是同一份 outline。
       模态打开后其余内容会被 aria-hidden，所以这条要在点击之前读。 */
    const rail = screen.getByRole("complementary", { name: "作者与继续阅读" });
    expect(rail.querySelector('nav[aria-label="文章目录"]')).not.toBeNull();

    fireEvent.click(triggers[0]!);
    const dialog = await screen.findByRole("dialog", { name: "目录" });
    expect(within(dialog).getByRole("link", { name: "二级标题" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^#/),
    );
    expect(dialog.querySelector(".article-body")).toBeNull();
  });

  it("applies the reading settings to the real body", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    const { container } = renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    /* The ladder lives in the 阅读设置 sheet now — the rail only opens it. */
    fireEvent.click(screen.getAllByRole("button", { name: "阅读设置" })[0]!);
    const panel = await screen.findByRole("dialog", { name: "阅读设置" });
    fireEvent.click(within(panel).getByRole("button", { name: "增大字号" }));
    fireEvent.click(within(panel).getByRole("button", { name: "宽" }));

    const column = container.querySelector(".article-body")?.parentElement as HTMLElement | null;
    expect(column?.className).toContain("[&_.article-body_h2]:text-[1.5556em]");
    expect(column?.className).toContain("[&_.article-body_h3]:text-[1.2em]");
    expect(column?.className).toContain(
      "margin-top:max(3rem,calc(var(--reading-body-size)*2.667))",
    );
    /* Radix hides the page behind the sheet (`aria-hidden`), so query the title
       directly instead of by role. */
    const title = container.querySelector("h1") as HTMLElement;
    expect(title.style.fontSize).toBe("");
    expect(column?.style.getPropertyValue("--reading-body-size")).toBe("20px");
    expect(column?.style.getPropertyValue("--reader-line-height")).toBe("2");

    fireEvent.click(within(panel).getByRole("button", { name: "标准" }));
    expect(column?.style.getPropertyValue("--reader-line-height")).toBe("1.9");
    expect(column?.style.getPropertyValue("--reading-body-size")).toBe("20px");
  });

  it("keeps the shared body size off the outline and the tail", async () => {
    mocked.getArticle.mockResolvedValue(ARTICLE);
    const { container } = renderAt("a1");

    await screen.findByRole("heading", { name: "真实文章标题" });

    /*
     * An earlier cut of this batch put `font-size: 18px` on the page root to
     * make `68ch` resolve the same way it does in the reader. Measured on the
     * live page, that inheritance escaped into 14 kinds of element — the
     * outline headings, the comment block, the continue-reading card — none of
     * which are long-form prose. The measure is a width token for that reason,
     * and this assertion keeps it that way.
     */
    const root = container.querySelector("article");
    expect(root?.className).not.toContain("reading-surface");
  });
});
