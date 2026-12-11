import { useEffect, useId, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { articlesApi } from "@/api/articles/articles.api";
import type { ArticleDetail } from "@/api/articles/articles.types";
import type { PublicSeriesDetail } from "@/api/series/series.types";
import { ArticleMarkdownBody, extractArticleOutline } from "@/lib/article-markdown";
import { prepareArticleBodyForRead } from "@/lib/article-body-read";

interface DiscoverReadingPanelProps {
  content: ArticleDetail | PublicSeriesDetail;
}

type ChapterState =
  { id: string; kind: "loading" | "error" } | { id: string; kind: "ready"; article: ArticleDetail };

export function DiscoverReadingPanel({ content }: DiscoverReadingPanelProps) {
  const headingPrefix = `${useId()}-heading-`;
  const directoryId = useId();
  const chapterLabelId = useId();
  const readingViewport = useRef<HTMLDivElement>(null);
  const chapters = "chapters" in content ? content.chapters : null;
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [chapterState, setChapterState] = useState<ChapterState | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [outlineExpanded, setOutlineExpanded] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(min-width: 1024px)").matches;
  });
  const chapterId =
    chapters?.find((chapter) => chapter.articleId === selectedChapter)?.articleId ??
    chapters?.[0]?.articleId;
  const activeChapterIndex =
    chapters?.findIndex((chapter) => chapter.articleId === chapterId) ?? -1;
  const activeChapter = activeChapterIndex >= 0 ? chapters?.[activeChapterIndex] : undefined;

  useEffect(() => {
    if (!chapterId) return;
    if (readingViewport.current) readingViewport.current.scrollTop = 0;
    let active = true;
    setChapterState({ id: chapterId, kind: "loading" });
    articlesApi
      .getArticle(chapterId)
      .then((article) => {
        if (active) setChapterState({ id: chapterId, kind: "ready", article });
      })
      .catch(() => {
        if (active) setChapterState({ id: chapterId, kind: "error" });
      });
    return () => {
      active = false;
    };
  }, [chapterId, retryKey]);

  const article =
    "body" in content
      ? content
      : chapterState?.id === chapterId && chapterState?.kind === "ready"
        ? chapterState.article
        : null;
  const prepared = useMemo(
    () => (article ? prepareArticleBodyForRead(article.body) : null),
    [article],
  );
  const outline = useMemo(
    () => (prepared ? extractArticleOutline(prepared.markdown, headingPrefix) : []),
    [prepared, headingPrefix],
  );
  const chapterError = chapterState?.id === chapterId && chapterState?.kind === "error";
  const visibleOutline = outlineExpanded ? outline : outline.slice(0, 6);
  /*
   * Which of the viewport's four states is on screen. Including the chapter id
   * matters: switching from chapter one to chapter two passes through `loading`
   * and back to `ready`, and without the id the two `ready` frames would share a
   * key and swap in place with no entry animation at all.
   */
  const panelStateKey =
    article && prepared
      ? `ready-${chapterId ?? "article"}`
      : chapterError
        ? `error-${chapterId}`
        : chapterId
          ? `loading-${chapterId}`
          : "empty";

  const locateHeading = (id: string) => {
    const viewport = readingViewport.current;
    const heading = document.getElementById(id);
    if (!viewport || !heading || !viewport.contains(heading)) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
    const inset = parseFloat(getComputedStyle(viewport).paddingTop) || 16;
    const sheetScroll = viewport.closest("[data-reading-scroll]");
    if (sheetScroll instanceof HTMLElement) {
      sheetScroll.scrollTo({
        top: Math.max(
          0,
          sheetScroll.scrollTop +
            heading.getBoundingClientRect().top -
            sheetScroll.getBoundingClientRect().top -
            inset,
        ),
        behavior,
      });
      return;
    }
    if (window.matchMedia("(max-width: 1023px)").matches) {
      // On narrow screens the document owns scrolling; the body has no scroll box.
      const header = document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 0;
      const toolbar = viewport
        .closest("[data-discover-variant]")
        ?.querySelector<HTMLElement>("[data-reading-toolbar]");
      const toolbarBottom = toolbar
        ? (parseFloat(getComputedStyle(toolbar).top) || header) +
          toolbar.getBoundingClientRect().height
        : 0;
      window.scrollTo({
        top: Math.max(
          0,
          window.scrollY +
            heading.getBoundingClientRect().top -
            Math.max(header, toolbarBottom) -
            inset,
        ),
        behavior,
      });
    } else {
      viewport.scrollTo({
        top: Math.max(
          0,
          viewport.scrollTop +
            heading.getBoundingClientRect().top -
            viewport.getBoundingClientRect().top -
            inset,
        ),
        behavior,
      });
    }
  };

  const showDirectory = Boolean(chapters) || outline.length > 0;

  return (
    <div className="contents">
      {showDirectory ? (
        <nav
          aria-label={chapters ? "章节目录" : "文章目录"}
          className="discover-directory min-w-0 rounded-lg bg-muted/40 px-2 lg:rounded-none lg:bg-transparent lg:px-0"
        >
        <button
          type="button"
          aria-expanded={directoryOpen}
          aria-controls={directoryId}
          onClick={() => setDirectoryOpen((open) => !open)}
          className="focus-ring min-h-11 w-full rounded-md px-2 text-left text-sm text-accent-strong lg:hidden"
        >
          {directoryOpen ? "收起目录" : chapters ? "章节与文章目录" : "展开文章目录"}
        </button>
        <div
          id={directoryId}
          className="discover-directory-content space-y-3"
          data-open={directoryOpen}
        >
          {chapters &&
            (chapters.length ? (
              <div className="block text-xs font-medium text-muted-foreground">
                <span id={chapterLabelId}>切换章节</span>
                {/*
                 * A non-modal DropdownMenu, not a Radix Select: Select wraps its
                 * content in RemoveScroll unconditionally (react-select/dist/
                 * index.mjs, the SelectContent.RemoveScroll slot), which locks the
                 * document and removes the page scrollbar the moment the menu opens.
                 * The non-modal menu branch disables scroll lock (react-menu/dist/
                 * index.mjs MenuRootContentNonModal), so page layout stays put.
                 */}
                <DropdownMenu.Root modal={false}>
                  <DropdownMenu.Trigger
                    aria-labelledby={chapterLabelId}
                    title={activeChapter?.title ?? undefined}
                    className="discover-chapter-trigger focus-ring mt-2 flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border/70 bg-card px-2.5 text-left text-sm text-foreground"
                  >
                    <span className="block min-w-0 flex-1 truncate">
                      {activeChapterIndex >= 0 ? `${activeChapterIndex + 1}. ` : ""}
                      {activeChapter?.title ||
                        (activeChapterIndex >= 0 ? `${activeChapterIndex + 1} 章` : "")}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={4}
                      // `z-menu` (--z-menu: 40): this is a menu-layer portal, not
                      // a popover — it must not outrank the popover rung (50).
                      className="discover-chapter-menu z-menu max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] w-max min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[min(22rem,92vw)] overflow-y-auto rounded-lg border border-border/70 p-1 text-foreground"
                    >
                      <DropdownMenu.RadioGroup
                        value={chapterId}
                        onValueChange={(value) => {
                          setSelectedChapter(value);
                          if (
                            typeof window === "undefined" ||
                            typeof window.matchMedia !== "function" ||
                            !window.matchMedia("(min-width: 1024px)").matches
                          ) {
                            setOutlineExpanded(false);
                          }
                        }}
                      >
                        {chapters.map((chapter, index) => (
                          <DropdownMenu.RadioItem
                            key={chapter.articleId}
                            value={chapter.articleId}
                            title={chapter.title || `第 ${index + 1} 章`}
                            className="discover-chapter-option relative flex cursor-pointer select-none items-start gap-1.5 rounded-md py-1.5 pl-2 pr-6 text-meta !leading-5 outline-none"
                          >
                            <span className="block min-w-0 truncate">
                              {index + 1}. {chapter.title || `第 ${index + 1} 章`}
                            </span>
                            <DropdownMenu.ItemIndicator className="absolute right-1.5 top-1.5">
                              <Check className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
                            </DropdownMenu.ItemIndicator>
                          </DropdownMenu.RadioItem>
                        ))}
                      </DropdownMenu.RadioGroup>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">暂无章节</p>
            ))}
          {outline.length ? (
            /*
             * Keyed by chapter: the outline is a fresh set of headings per
             * chapter, but the list element itself never unmounts, so without
             * the key a switch would repaint the links in place.
             */
            <div key={`outline-${chapterId ?? "article"}`} className="discover-content-in">
              <h3 className="discover-toc-heading">
                文章目录<span aria-hidden>· {outline.length}</span>
              </h3>
              <ul className="space-y-0.5">
                {visibleOutline.map((heading) => (
                  <li key={heading.id}>
                    <a
                      href={`#${heading.id}`}
                      data-level={heading.level}
                      onClick={(event) => {
                        event.preventDefault();
                        locateHeading(heading.id);
                      }}
                      className="discover-toc-item focus-ring block break-words"
                    >
                      {heading.text}
                    </a>
                  </li>
                ))}
              </ul>
              {outline.length > 6 && (
                <button
                  type="button"
                  aria-expanded={outlineExpanded}
                  onClick={() => setOutlineExpanded((open) => !open)}
                  className="focus-ring min-h-11 rounded px-2 text-xs text-accent-strong lg:hidden"
                >
                  {outlineExpanded ? "收起小节" : `显示全部 ${outline.length} 个小节`}
                </button>
              )}
            </div>
          ) : (
            <p className="px-2 text-xs text-muted-foreground">暂无小节标题</p>
          )}
        </div>
      </nav>
      ) : null}
      <section
        aria-label="正文预览"
        className="discover-reading-body min-w-0"
      >
        {/* A native scroll viewport needs a tab stop so keyboard readers can scroll its full body. */}
        {/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- Keyboard access to the native scroll region. */}
        <div
          ref={readingViewport}
          data-reading-viewport
          role="region"
          tabIndex={0}
          aria-label="阅读正文"
          className="discover-reading-viewport focus-ring break-words"
          aria-busy={Boolean(chapterId && !article && !chapterError)}
        >
          {/*
           * Keyed on which of the four states is on screen, not on the text:
           * a chapter switch swaps ready → loading → ready, and each of those is
           * a different thing arriving, so each deserves its own entry. The key
           * sits *inside* the viewport, never on it — the viewport is the scroll
           * box the reader keeps across switches, and remounting it would reset
           * the position the effect above deliberately manages.
           */}
          <div key={panelStateKey} className="discover-content-in">
            {article && prepared ? (
              <ArticleMarkdownBody body={prepared.markdown} headingIdPrefix={headingPrefix} />
            ) : chapterError ? (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">
                  章节加载失败，请重试。
                </p>
                <button
                  type="button"
                  onClick={() => setRetryKey((key) => key + 1)}
                  className="focus-ring min-h-11 rounded px-2 text-sm text-accent-strong"
                >
                  重新加载章节
                </button>
              </div>
            ) : chapterId ? (
              <p role="status" className="text-sm text-muted-foreground">
                章节加载中...
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">暂无可阅读章节</p>
            )}
          </div>
        </div>
        {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
      </section>
    </div>
  );
}
