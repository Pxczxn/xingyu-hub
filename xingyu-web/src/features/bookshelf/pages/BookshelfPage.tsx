import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { bookshelfApi } from "@/api/bookshelf/bookshelf.api";
import type { BookshelfCard } from "@/api/bookshelf/bookshelf.types";
import { ArchetypeFrame } from "@/components/layout";
import { PageMasthead } from "@/components/shared/PageMasthead";
import { PageState } from "@/components/shared/PageState";
import { SeriesCover } from "@/components/visual/SeriesCover";
import { Button } from "@/components/ui/button";
import { formatMonthDay, formatRelativeTime } from "@/lib/relative-time";

function objectTypeLabel(item: BookshelfCard): string {
  if (!item.objectType || item.objectType === "SERIES") return "星册";
  return item.objectType;
}

export function BookshelfPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [items, setItems] = useState<BookshelfCard[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    bookshelfApi
      .list()
      .then((page) => {
        if (!active) return;
        setItems(page.items ?? []);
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

  const hasItems = !loading && !error && items.length > 0;

  return (
    <ArchetypeFrame
      skeleton="SK6"
      header="line"
      density="compact"
      headerSlot={
        <PageMasthead title="我的书架" description="已订阅的星册会出现在这里。" />
      }
      rail={hasItems ? <BookshelfRail items={items} /> : null}
      railLabel="书架侧栏"
    >
      {loading ? <PageState kind="loading" /> : null}
      {!loading && error ? (
        <>
          <PageState kind="error" />
          <div className="text-center">
            <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
              重新加载
            </Button>
          </div>
        </>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <PageState
          kind="empty"
          title="暂时还没有订阅的星册"
          description="订阅星册后会显示在书架中。"
        />
      ) : null}
      {hasItems ? (
        <ul aria-label="我的书架星册" className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => {
            const updated = formatRelativeTime(item.updatedAt) ?? formatMonthDay(item.updatedAt);
            return (
              <li key={item.id} className="min-w-0">
                <Link
                  to={`/series/${encodeURIComponent(item.id)}`}
                  className="card-lift focus-ring flex h-full gap-4 rounded-card border border-border/70 bg-card p-4"
                >
                  <SeriesCover
                    stableKey={item.id}
                    title={item.title}
                    coverUrl={item.cover}
                    variant="cover"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <h3 className="line-clamp-2 text-h3 text-primary">{item.title}</h3>
                    {item.summary ? (
                      <p className="mt-1 line-clamp-2 text-meta text-muted-foreground">
                        {item.summary}
                      </p>
                    ) : null}
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-caption text-muted-foreground">
                      <span className="rounded-chip border border-border/70 bg-surface-sunken px-1.5 py-0.5 text-foreground-soft">
                        {objectTypeLabel(item)}
                      </span>
                      {item.authorName ? <span className="truncate">{item.authorName}</span> : null}
                      {updated ? (
                        <time dateTime={item.updatedAt ?? undefined} className="ml-auto tabular-nums">
                          {updated}
                        </time>
                      ) : null}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </ArchetypeFrame>
  );
}

function BookshelfRail({ items }: { items: BookshelfCard[] }) {
  const latest = [...items]
    .sort((a, b) => updatedAtMs(b.updatedAt) - updatedAtMs(a.updatedAt))
    .slice(0, 3);
  const newestLabel = formatRelativeTime(latest[0]?.updatedAt);

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="bookshelf-rail-overview"
        className="rounded-xl border border-border/70 bg-card p-4"
      >
        <h2 id="bookshelf-rail-overview" className="text-h2 text-primary">
          书架概览
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <dt className="text-caption text-muted-foreground">在架星册</dt>
            <dd className="mt-1 text-title font-semibold tabular-nums text-primary">
              {items.length}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">最近更新</dt>
            <dd className="mt-1 text-meta text-foreground-soft">{newestLabel ?? "暂无记录"}</dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="bookshelf-rail-latest"
        className="rounded-xl border border-border/70 bg-card p-4"
      >
        <h2 id="bookshelf-rail-latest" className="text-h2 text-primary">
          最近更新
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {latest.map((item) => (
            <li key={item.id} className="flex items-baseline justify-between gap-3">
              <Link
                to={`/series/${encodeURIComponent(item.id)}`}
                className="focus-ring min-w-0 truncate text-meta text-foreground-soft hover:text-accent-strong hover:underline"
              >
                {item.title}
              </Link>
              <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                {formatMonthDay(item.updatedAt) ?? "—"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function updatedAtMs(value?: string | null): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}
