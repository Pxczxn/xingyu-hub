import { Heart } from "lucide-react";
import type { ContentSummary } from "@/api/common.types";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";

/*
 * 榜单行 —— 观测档案的一行 (2026-12-08 重做)。
 *
 * 旧版是「小号名次 + 标题 + 灰色胶囊热度」，三张榜读起来像同一张表的三份
 * 拷贝。现在名次是整栏唯一的重音：前三名放大成全栏唯一的蓝，第四名起退回
 * 正文级；右缘的热度是数字，不是彩色胶囊。行间细线与对齐轴见 discover.css
 * 的 `.rank-board` / `.rank-row`。
 *
 * 名次 = 数据下标 + 1，加载更多接续 21、22…，永远不在客户端重排服务端顺序。
 * 整行可点，打开同一个阅读层（sheet）。系列报订阅数、文章/动态报赞数——
 * 两种热度不同质，不互相替代；没有上报就不渲染（不编数字）。
 */
export function RankedList({
  items,
  onToggleExpand,
  label,
  startRank = 1,
  multilineLines,
}: {
  items: ContentSummary[];
  onToggleExpand: (item: ContentSummary) => void;
  /** 列表的可访问名——文章榜/动态榜各一份，不能都叫"榜单"。 */
  label: string;
  startRank?: number;
  multilineLines?: 1 | 2 | 3;
}) {
  return (
    <ol className="rank-board__list" aria-label={label}>
      {items.map((item, index) => {
        const rank = startRank + index;
        const onStage = rank <= 3;
        const lines = multilineLines ?? (item.objectType === "MOMENT" ? 2 : 1);
        /* 文章/动态报赞数（爱心图标 + 数字），系列报订阅数（纯文字）——两种热度不同质。 */
        const likes = item.objectType === "SERIES" ? null : item.likeCount;
        const subscribers = item.objectType === "SERIES" ? item.subscriberCount : null;
        return (
          <li key={`${item.objectType ?? ""}:${item.id}`} className="rank-row">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onToggleExpand(item)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onToggleExpand(item);
                }
              }}
              className="rank-row__hit focus-ring"
              aria-label={`第 ${rank} 名：${item.title}`}
            >
              <span
                className="rank-row__ordinal"
                data-stage={onStage ? "true" : undefined}
                aria-hidden="true"
              >
                {rank}
              </span>
              <div className="rank-row__main">
                <h3
                  className={
                    lines === 3
                      ? "rank-row__title rank-row__title--voices"
                      : lines === 2
                        ? "rank-row__title rank-row__title--multiline"
                        : "rank-row__title"
                  }
                >
                  {item.title}
                </h3>
                <p className="rank-row__meta">
                  {[
                    item.authorName,
                    item.updatedAt ? (
                      <time
                        key="time"
                        dateTime={item.updatedAt}
                        title={formatDateTime(item.updatedAt) ?? undefined}
                      >
                        {formatRelativeTime(item.updatedAt) ?? item.updatedAt}
                      </time>
                    ) : null,
                    /* 热度并入 meta 行（作者 · 日期 · 赞数/订阅），不再单占行尾一列。
                       爱心是装饰，数字后的 sr-only「赞」供读屏读出完整语义。 */
                    likes ? (
                      <span key="heat" className="rank-row__heat">
                        <Heart className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {likes}
                        <span className="sr-only"> 赞</span>
                      </span>
                    ) : subscribers ? (
                      <span key="heat" className="rank-row__heat">
                        {subscribers} 订阅
                      </span>
                    ) : null,
                  ]
                    .filter((part) => part !== null)
                    .map((part, partIndex) => (
                      <span key={partIndex} className="inline-flex items-center">
                        {partIndex > 0 ? (
                          <span className="px-1.5" aria-hidden>
                            ·
                          </span>
                        ) : null}
                        {part}
                      </span>
                    ))}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
