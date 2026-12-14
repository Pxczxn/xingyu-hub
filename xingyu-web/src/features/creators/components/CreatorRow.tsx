import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, FileText, Users } from "lucide-react";
import type { CreatorSummary } from "@/api/creators/creators.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function creatorSummaryDisplayName(creator: CreatorSummary): string {
  return creator.displayName?.trim() || creator.username;
}

export function creatorSummaryInitial(creator: CreatorSummary): string {
  return creatorSummaryDisplayName(creator).slice(0, 1).toUpperCase();
}

export function CreatorRow({
  creator,
  onToggleFollow,
  onSelectTopic,
  followPending,
}: {
  creator: CreatorSummary;
  onToggleFollow: (creator: CreatorSummary) => void;
  onSelectTopic?: (topicName: string) => void;
  followPending: boolean;
}) {
  const name = creatorSummaryDisplayName(creator);
  const work = creator.latestWork;
  const visibleTopics = creator.topics.slice(0, 3);

  return (
    <article
      data-testid={`creator-card-${creator.username}`}
      className="group flex h-full flex-col rounded-card border border-border/80 bg-card p-5 transition-colors hover:border-border-strong/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Link
            to={`/u/${encodeURIComponent(creator.username)}`}
            aria-hidden="true"
            tabIndex={-1}
            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/10 text-meta font-semibold text-primary ring-1 ring-accent/10"
          >
            {creator.avatar ? (
              <img src={creator.avatar} alt="" className="h-full w-full object-cover" loading="lazy" />
            ) : (
              creatorSummaryInitial(creator)
            )}
          </Link>

          <div className="min-w-0">
            <h3 className="truncate text-h3 leading-tight text-primary">
              <Link
                to={`/u/${encodeURIComponent(creator.username)}`}
                className="transition-colors hover:text-accent-strong"
              >
                {name}
              </Link>
            </h3>
            <p className="mt-0.5 truncate text-caption text-muted-foreground">
              @{creator.username}
            </p>
          </div>
        </div>

        {/*
         * `following` 未知（null/undefined）时不画开关。
         *
         * 2026-12-14：这是长期契约（「错误的方向比没有开关更糟」）——服务端
         * 没给出关注态时，按钮会以「关注」示人，实际可能已经是关注中的关系；
         * 那一下点击要么是无效写，要么把用户的真实选择掩盖掉。
         */}
        {!creator.owner && typeof creator.following === "boolean" ? (
          <Button
            type="button"
            size="sm"
            variant={creator.following ? "ghost" : "outline"}
            className={cn(
              "h-7 shrink-0 px-3 text-caption",
              creator.following
                ? "text-muted-foreground hover:bg-surface-sunken hover:text-primary"
                : "hover:border-primary hover:bg-primary hover:text-primary-foreground",
            )}
            disabled={followPending}
            onClick={() => onToggleFollow(creator)}
          >
            {creator.following ? "已关注" : "关注"}
          </Button>
        ) : null}
      </div>

      <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-meta leading-relaxed text-foreground-soft">
        {creator.bio?.trim() || "持续在星语分享创作。"}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption text-muted-foreground">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Users className="h-3.5 w-3.5 text-foreground-subtle" aria-hidden />
          <span className="font-medium text-foreground-soft">{creator.followerCount}</span> 粉丝
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <FileText className="h-3.5 w-3.5 text-foreground-subtle" aria-hidden />
          <span className="font-medium text-foreground-soft">{creator.articleCount}</span> 篇
        </span>
        {creator.seriesCount > 0 ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <BookOpen className="h-3.5 w-3.5 text-foreground-subtle" aria-hidden />
            <span className="font-medium text-foreground-soft">{creator.seriesCount}</span> 星册
          </span>
        ) : null}
      </div>

      {visibleTopics.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {visibleTopics.map((topicName) => (
            <button
              key={topicName}
              type="button"
              onClick={() => onSelectTopic?.(topicName)}
              className="focus-ring rounded-chip border border-border/70 bg-surface-sunken/70 px-2 py-0.5 text-caption text-foreground-soft transition-colors hover:border-foreground/25 hover:text-primary"
            >
              {topicName}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-auto pt-3.5">
        <div className="rounded-md bg-surface-sunken/70 px-3 py-2 text-caption">
          {work ? (
            <Link
              to={
                work.type === "SERIES"
                  ? `/series/${encodeURIComponent(work.id)}`
                  : `/articles/${encodeURIComponent(work.id)}`
              }
              className="flex min-w-0 items-center gap-2 text-foreground transition-colors hover:text-accent-strong"
            >
              <span className="shrink-0 text-foreground-subtle">
                {work.type === "SERIES" ? "最新星册" : "最新文章"}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {work.title || "未命名作品"}
              </span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 text-foreground-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent-strong"
                aria-hidden
              />
            </Link>
          ) : (
            <span
              data-testid={`creator-no-work-${creator.username}`}
              className="text-foreground-subtle"
            >
              暂无公开作品
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
