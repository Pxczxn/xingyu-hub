import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { guideApi } from "@/api/guide/guide.api";
import type { GuideBlock, GuidePage } from "@/api/guide/guide.types";
import { ReaderOutlineButton } from "@/features/article/components/ReaderOutlineButton";
import { ArticleMarkdownBody, extractArticleOutline } from "@/lib/article-markdown";
import { READER_BODY_TYPOGRAPHY } from "@/lib/reader-body-typography";
import { useReaderPreferences } from "@/lib/reader-preferences";
import { cn } from "@/lib/cn";
import { ReaderCompactToolCluster, ReaderSettingsButton } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { GuideDocsShell } from "@/features/guide/components/GuideDocsShell";
import { GuidePager } from "@/features/guide/components/GuideTutorial";
import { adjacentGuides } from "@/features/guide/guide-catalog";
import { useGuideCatalog } from "@/features/guide/use-guide-catalog";

type LoadState = { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; page: GuidePage };

function blocksToMarkdown(blocks: GuideBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "heading") return `${"#".repeat(Math.min(Math.max(block.level, 2), 3))} ${block.text}`;
      if (block.type === "quote") return `> ${block.text}`;
      if (block.type === "code") {
        const fence = block.lang?.trim() ? `\`\`\`${block.lang}` : "```";
        return `${fence}\n${block.text}\n\`\`\``;
      }
      return block.text;
    })
    .join("\n\n");
}

function rulesMarkdown(page: GuidePage): string {
  if (page.blocks && page.blocks.length > 0) return blocksToMarkdown(page.blocks);
  return page.body;
}

export function RulesPage() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    guideApi
      .getCommunityRules()
      .then((page) => {
        if (active) setState({ kind: "ready", page });
      })
      .catch(() => {
        if (active) setState({ kind: "unavailable" });
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "unavailable") {
    return (
      <div className="section-gap">
        <PageState
          kind="error"
          title="社区规则暂不可用"
          description="请稍后重试，或先查看星语指南。"
        />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
        <p className="text-center">
          <Link to="/guide" className="text-sm text-accent-strong hover:underline">
            查看星语指南
          </Link>
        </p>
      </div>
    );
  }

  return <RulesReading page={state.page} />;
}

function RulesReading({ page }: { page: GuidePage }) {
  const { fontSize, lineHeight, setFontSize, setLineHeight } = useReaderPreferences();
  const markdown = useMemo(() => rulesMarkdown(page), [page]);
  const outline = useMemo(() => extractArticleOutline(markdown), [markdown]);
  const { catalog } = useGuideCatalog();
  const { previous, next } = adjacentGuides("community-rules", catalog);
  const bodyStyle = {
    "--reading-body-size": `${fontSize}px`,
    "--reader-line-height": String(lineHeight),
  } as CSSProperties;

  const settings = (
    <ReaderSettingsButton
      fontSize={fontSize}
      onFontSize={setFontSize}
      lineHeight={lineHeight}
      onLineHeight={setLineHeight}
    />
  );

  return (
    <article>
      <GuideDocsShell
        outline={outline}
        asideRight={
          <div className="flex justify-end">
            <ReaderSettingsButton
              size="sm"
              fontSize={fontSize}
              onFontSize={setFontSize}
              lineHeight={lineHeight}
              onLineHeight={setLineHeight}
            />
          </div>
        }
      >
        <div className="rounded-card border border-border bg-card px-3 py-6 max-md:-mx-4 md:p-6 min-[1024px]:px-14 min-[1024px]:py-12">
          <header>
            <nav
              aria-label="指南路径"
              className="mb-4 flex flex-wrap items-center gap-1.5 text-meta text-muted-foreground"
            >
              <Link
                to="/guide"
                className="focus-ring rounded-sm transition-colors hover:text-accent-strong"
              >
                指南
              </Link>
              <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-border" />
              <span className="min-w-0 truncate">{page.title}</span>
            </nav>
            <div className="flex items-start justify-between gap-4">
              <p className="eyebrow">规则</p>
              <ReaderCompactToolCluster placement="header">
                <ReaderOutlineButton items={outline} label="指南目录" />
                {settings}
              </ReaderCompactToolCluster>
            </div>
            <h1 className="mt-3 text-h1 text-primary">{page.title}</h1>
          </header>

          <div className={cn("mt-8", READER_BODY_TYPOGRAPHY)} style={bodyStyle}>
            <ArticleMarkdownBody body={markdown} />
          </div>

          {previous || next ? (
            <footer className="mt-14 border-t border-border pt-8">
              <GuidePager previous={previous} next={next} />
            </footer>
          ) : null}
        </div>
      </GuideDocsShell>

      <ReaderCompactToolCluster placement="column">
        <ReaderOutlineButton items={outline} label="指南目录" />
        {settings}
      </ReaderCompactToolCluster>
    </article>
  );
}
