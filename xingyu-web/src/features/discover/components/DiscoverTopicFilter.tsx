import { useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SearchField } from "@/components/shared/SearchField";
import type { TopicSummary } from "@/api/topics/topics.types";
import { cn } from "@/lib/cn";

interface DiscoverTopicFilterProps {
  topics: TopicSummary[];
  activeTopic: string;
  onTopicChange: (topic: string) => void;
  topicsError?: boolean;
}

/*
 * 模糊匹配（2026-12-08，用户：弹窗支持搜索话题、支持模糊搜索）。
 *
 * 三层递进，全部大小写不敏感：
 * 1. 子串：`设计` 命中 `设计`、`产品设计`；
 * 2. 子序列：`城步` 命中 `城市散步`（按字序跳着打也行，中文最常用的
 *    「模糊」手感）；实现是双指针单趟扫描，O(n)；
 * 3. slug：`tech` 命中 `技术`（英文标识是话题的另一半身份）。
 * 不引依赖——话题量级（几十个）不需要拼音库/编辑距离，手感优先于完备。
 */
function fuzzyMatch(haystack: string, query: string): boolean {
  if (haystack.includes(query)) return true;
  let i = 0;
  for (const ch of haystack) {
    if (ch === query[i]) i += 1;
    if (i === query.length) return true;
  }
  return false;
}

/*
 * 发现页「筛选」：全局排序条右端的话题入口（2026-12-07 IA 收敛）。
 *
 * - 触发器显示当前话题名（第一现场），没选时显示「筛选」；点开 Modal 点选即关。
 * - 弹窗顶部有搜索框（复用话题广场同款 SearchField）：空查询走默认列表，
 *   非空查询切到模糊过滤——此时 0 条的话题也参与（用户点名要找它），
 *   「全部话题」复位行隐藏（复位先清搜索词，两件事不该混在一屏）。
 *   回车选中第一个命中项；关闭弹窗即清空搜索词，下次打开从零开始。
 * - 排序沿用旧侧栏口径：`lastPublishedAt` 倒序（哪扇门刚有人进去），0 条沉底——
 *   数据不全（undefined 计数/时间）时照常显示，不冒充 0。
 * - 动态 Tab（type=MOMENT）不渲染本组件：话题只归类文章，弹窗在动态流上
 *   是一扇假门（见 DiscoverPage 的 topicOverridesType 说明）。
 */
export function DiscoverTopicFilter({
  topics,
  activeTopic,
  onTopicChange,
  topicsError,
}: DiscoverTopicFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;

  const sortedTopics = useMemo(() => {
    const isEmpty = (topic: TopicSummary) => topic.contentCount === 0;
    return [...topics].sort((a, b) => {
      if (isEmpty(a) !== isEmpty(b)) return isEmpty(a) ? 1 : -1;
      const aTime = a.lastPublishedAt ? Date.parse(a.lastPublishedAt) : 0;
      const bTime = b.lastPublishedAt ? Date.parse(b.lastPublishedAt) : 0;
      if (aTime !== bTime) return bTime - aTime;
      return (b.contentCount ?? 0) - (a.contentCount ?? 0);
    });
  }, [topics]);

  const matchedTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedTopics;
    return sortedTopics.filter((topic) =>
      fuzzyMatch(`${topic.name} ${topic.slug}`.toLowerCase(), q),
    );
  }, [sortedTopics, query]);

  const activeTopicName = topics.find((topic) => topic.slug === activeTopic)?.name;
  const rowClass = (active: boolean) =>
    cn(
      "focus-ring flex w-full items-center justify-between rounded-chip px-3 py-2 text-left text-meta transition-colors",
      active
        ? "bg-muted font-medium text-primary"
        : "text-muted-foreground hover:bg-muted/60 hover:text-primary",
    );

  const pick = (slug: string) => {
    onTopicChange(slug);
    /* 受控关闭不走 Radix 的 onOpenChange，清词要自己来。 */
    setQuery("");
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        /* 关闭即清空搜索词：下次打开是干净的全量列表。 */
        if (!next) setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="按话题筛选"
          className={cn(
            "focus-ring flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-1.5 py-2 text-meta transition-colors lg:px-1 lg:py-1",
            activeTopicName
              ? "font-semibold text-primary"
              : "text-muted-foreground hover:text-primary",
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          {activeTopicName ?? "筛选"}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-sm p-4">
        <DialogTitle>按话题筛选</DialogTitle>
        <div className="mt-3">
          <SearchField
            value={query}
            onChange={setQuery}
            ariaLabel="搜索话题"
            placeholder="模糊搜索话题名称或标识"
            className="w-full sm:w-full"
            onKeyDown={(event) => {
              if (event.key === "Enter" && matchedTopics.length > 0) {
                event.preventDefault();
                pick(matchedTopics[0].slug);
              }
            }}
          />
        </div>
        {topicsError ? (
          <p role="status" className="text-caption text-muted-foreground">
            话题暂时无法加载。
          </p>
        ) : null}
        {topicsError || matchedTopics.length > 0 ? (
          /*
           * topicsError 时列表虽然一条没有，复位行仍要渲染：用户可能带着一个
           * 已失效的话题筛选站在弹窗里，「全部话题」是他唯一的出口——不能
           * 因为话题列表加载失败就把门焊死。
           */
          <ul className="mt-2 max-h-80 overflow-y-auto">
            {!searching ? (
              <li>
                <button
                  type="button"
                  onClick={() => pick("")}
                  aria-pressed={!activeTopic}
                  className={rowClass(!activeTopic)}
                >
                  全部话题
                </button>
              </li>
            ) : null}
            {matchedTopics.map((topic) => (
              <li key={topic.id}>
                <button
                  type="button"
                  onClick={() => pick(topic.slug)}
                  aria-pressed={activeTopic === topic.slug}
                  className={rowClass(activeTopic === topic.slug)}
                >
                  <span className="min-w-0 truncate">{topic.name}</span>
                  {typeof topic.contentCount === "number" && topic.contentCount > 0 ? (
                    <span className="shrink-0 tabular-nums text-foreground-subtle">
                      {topic.contentCount}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !topicsError && (
            <p role="status" className="mt-4 text-center text-caption text-muted-foreground">
              {searching ? `没有匹配「${query.trim()}」的话题` : "社区还没有话题"}
            </p>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
