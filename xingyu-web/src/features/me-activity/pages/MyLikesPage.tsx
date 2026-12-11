import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/client";
import { myLikesApi } from "@/api/me-activity/me-activity.api";
import { MY_ACTIVITY_LIMIT, type MyLikeView } from "@/api/me-activity/me-activity.types";
import { ArchetypeFrame } from "@/components/layout";
import { contentHref } from "@/components/shared/ContentCard";
import { PageMasthead } from "@/components/shared/PageMasthead";
import { PageState } from "@/components/shared/PageState";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/relative-time";

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; expired: boolean }
  | { kind: "ready"; likes: MyLikeView[] };

function isAuthError(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 401 || err.problem.code === "AUTH_REQUIRED")
  );
}

function formatTime(value: string): string {
  return formatRelativeTime(value) ?? value;
}

function contentTypeLabel(type?: string | null): string {
  const normalized = type?.toUpperCase();
  if (normalized === "ARTICLE") return "文章";
  if (normalized === "SERIES") return "星册";
  if (normalized === "MOMENT") return "此刻";
  return type ?? "";
}

function createdAtMs(value?: string | null): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function MyLikesPage() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });

    myLikesApi
      .list()
      .then((likes) => {
        if (active) setState({ kind: "ready", likes });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({ kind: "error", expired: isAuthError(err) });
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState
          kind="error"
          title="加载失败"
          description={
            state.expired ? "登录状态已过期，请重新登录。" : "无法读取你的点赞记录，请稍后重试。"
          }
        />
        {state.expired ? (
          <p className="text-center">
            <Link to="/login" className="text-sm text-accent-strong hover:underline">
              去登录
            </Link>
          </p>
        ) : (
          <div className="text-center">
            <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
              重新加载
            </Button>
          </div>
        )}
      </div>
    );
  }

  const { likes } = state;
  const availableTypes = Array.from(new Set(likes.map((like) => like.objectType).filter(Boolean)));
  const filteredLikes =
    typeFilter === "ALL" ? likes : likes.filter((like) => like.objectType === typeFilter);

  return (
    <ArchetypeFrame
      skeleton="SK6"
      header="line"
      density="compact"
      headerSlot={
        <PageMasthead
          title="我的喜欢"
          description="你当前点赞过的内容。取消点赞后，条目会从这里移除。"
        />
      }
      rail={likes.length > 0 ? <LikesRail likes={likes} /> : null}
      railLabel="点赞侧栏"
    >
      <section aria-label="点赞记录" className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-border/70 pb-2">
          <h2 className="section-heading">点赞记录</h2>
          <div className="flex flex-wrap items-center gap-2">
            {availableTypes.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按类型筛选">
                <button
                  type="button"
                  onClick={() => setTypeFilter("ALL")}
                  className={cn(
                    "rounded-pill border px-2.5 py-0.5 text-caption transition-colors",
                    typeFilter === "ALL"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border/70 bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  全部
                </button>
                {availableTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTypeFilter(type)}
                    className={cn(
                      "rounded-pill border px-2.5 py-0.5 text-caption transition-colors",
                      typeFilter === type
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border/70 bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {contentTypeLabel(type)}
                  </button>
                ))}
              </div>
            ) : null}
            <span className="text-caption tabular-nums text-muted-foreground">
              最多 {MY_ACTIVITY_LIMIT} 条
            </span>
          </div>
        </div>

        {likes.length === 0 ? (
          <PageState
            kind="empty"
            title="还没有点赞过的内容"
            description="在文章、此刻或星册下点「喜欢」后会显示在这里。"
          />
        ) : (
          <ul aria-label="我的点赞列表" className="mt-4 grid gap-3">
            {filteredLikes.map((like) => (
              <li key={`${like.objectType}:${like.objectId}`}>
                <Link
                  to={contentHref({ id: like.objectId, objectType: like.objectType })}
                  className="card-lift focus-ring flex flex-col gap-2 rounded-card border border-border/70 bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-chip border border-border/70 bg-surface-sunken px-2 py-0.5 text-caption text-foreground-soft">
                      {contentTypeLabel(like.objectType)}
                    </span>
                    <time
                      dateTime={like.createdAt}
                      className="text-caption tabular-nums text-muted-foreground"
                    >
                      {formatTime(like.createdAt)}
                    </time>
                  </div>
                  <p className="line-clamp-2 text-h3 text-primary">{like.title || like.objectId}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-center">
        <Link to="/discover" className={cn(buttonVariants({ variant: "outline" }), "text-sm")}>
          去探索更多内容
        </Link>
      </p>
    </ArchetypeFrame>
  );
}

function LikesRail({ likes }: { likes: MyLikeView[] }) {
  const latest = [...likes]
    .sort((a, b) => createdAtMs(b.createdAt) - createdAtMs(a.createdAt))
    .slice(0, 3);
  const typeCount = new Set(likes.map((like) => like.objectType)).size;

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="likes-rail-overview"
        className="rounded-card border border-border/70 bg-card p-4"
      >
        <h2 id="likes-rail-overview" className="text-h2 text-primary">
          点赞概览
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <dt className="text-caption text-muted-foreground">点赞条数</dt>
            <dd className="mt-1 text-metric leading-none tabular-nums text-primary">
              {likes.length}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">涉及类型</dt>
            <dd className="mt-1 text-metric leading-none tabular-nums text-primary">{typeCount}</dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="likes-rail-latest"
        className="rounded-card border border-border/70 bg-card p-4"
      >
        <h2 id="likes-rail-latest" className="text-h2 text-primary">
          最近点赞
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {latest.map((like) => (
            <li
              key={`${like.objectType}:${like.objectId}`}
              className="flex items-baseline justify-between gap-3"
            >
              <Link
                to={contentHref({ id: like.objectId, objectType: like.objectType })}
                className="focus-ring min-w-0 truncate text-meta text-foreground-soft hover:text-accent-strong hover:underline"
              >
                {like.title || like.objectId}
              </Link>
              <span className="shrink-0 text-caption text-muted-foreground">
                {contentTypeLabel(like.objectType)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
