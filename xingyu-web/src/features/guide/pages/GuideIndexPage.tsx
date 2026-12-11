import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { guideApi } from "@/api/guide/guide.api";
import type { GuidePage } from "@/api/guide/guide.types";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { GuideDocsShell } from "@/features/guide/components/GuideDocsShell";
import { toGuideCatalog } from "@/features/guide/guide-catalog";

export function GuideIndexPage() {
  const [pages, setPages] = useState<GuidePage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    guideApi
      .list()
      .then((data) => {
        if (!active) return;
        setPages(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const rows = useMemo(() => toGuideCatalog(pages), [pages]);
  const empty = !loading && !error && pages.length === 0;

  return (
    <GuideDocsShell>
      <header>
        <h1 className="text-h1 text-primary">星语指南</h1>
        <p className="mt-3 max-w-[40rem] text-body leading-7 text-muted-foreground">
          从第一次进入星语，到找到自己的创作与交流方式。
        </p>
      </header>

      {loading ? <PageState kind="loading" /> : null}
      {!loading && error ? (
        <>
          <PageState kind="error" />
          <div className="mt-4">
            <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
              重新加载
            </Button>
          </div>
        </>
      ) : null}
      {empty ? (
        <PageState kind="empty" title="暂无指南" description="指南发布后会在这里展示。" />
      ) : null}

      {!loading && !error && rows.length > 0 ? (
        <ul data-testid="guide-overview" className="mt-10 divide-y divide-border border-y border-border">
          {rows.map((entry) => (
            <li key={entry.href}>
              <Link
                to={entry.href}
                className="focus-ring group flex items-start justify-between gap-4 py-4"
              >
                <span>
                  <span className="block text-base font-medium text-primary group-hover:text-accent-strong">
                    {entry.title}
                  </span>
                  {entry.description ? (
                    <span className="mt-1 block text-meta leading-6 text-muted-foreground">
                      {entry.description}
                    </span>
                  ) : null}
                </span>
                <ChevronRight
                  aria-hidden
                  className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/70"
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </GuideDocsShell>
  );
}
