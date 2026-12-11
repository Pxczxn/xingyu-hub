import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { guideApi } from "@/api/guide/guide.api";
import type { GuidePage } from "@/api/guide/guide.types";
import { ApiError } from "@/api/client";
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

type LoadState =
  | { kind: "loading" }
  | { kind: "notfound" }
  | { kind: "error" }
  | { kind: "ready"; page: GuidePage };

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

export function GuideDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!slug) {
      setState({ kind: "notfound" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    guideApi
      .getBySlug(slug)
      .then((page) => {
        if (active) setState({ kind: "ready", page });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({ kind: isNotFound(err) ? "notfound" : "error" });
      });
    return () => {
      active = false;
    };
  }, [slug, reloadKey]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
        <p className="text-center">
          <BackToGuide />
        </p>
      </div>
    );
  }
  if (state.kind === "notfound") {
    return (
      <div className="section-gap">
        <PageState
          kind="empty"
          title="指南不存在或未发布"
          description="这篇指南可能已下线，或地址有误。"
        />
        <BackToGuide />
      </div>
    );
  }

  return <GuideReading page={state.page} />;
}

function GuideReading({ page }: { page: GuidePage }) {
  const { fontSize, lineHeight, setFontSize, setLineHeight } = useReaderPreferences();
  const outline = useMemo(() => extractArticleOutline(page.body), [page.body]);
  const { catalog } = useGuideCatalog();
  const { previous, next } = adjacentGuides(page.slug, catalog);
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
            <h1 className="text-h1 text-primary">{page.title}</h1>
            <ReaderCompactToolCluster placement="header">
              <ReaderOutlineButton items={outline} label="指南目录" />
              {settings}
            </ReaderCompactToolCluster>
          </div>
        </header>

        <div className={cn("mt-8", READER_BODY_TYPOGRAPHY)} style={bodyStyle}>
          <ArticleMarkdownBody body={page.body} />
        </div>

        {previous || next ? (
          <footer className="mt-14 border-t border-border pt-8">
            <GuidePager previous={previous} next={next} />
          </footer>
        ) : null}
      </GuideDocsShell>

      <ReaderCompactToolCluster placement="column">
        <ReaderOutlineButton items={outline} label="指南目录" />
        {settings}
      </ReaderCompactToolCluster>
    </article>
  );
}

function BackToGuide() {
  return (
    <Link to="/guide" className="text-sm text-accent-strong hover:underline">
      返回指南目录
    </Link>
  );
}
