import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type DiscoverSortOption = "latest" | "featured" | "interest" | "hot";

interface DiscoverSortControlProps {
  sort: DiscoverSortOption;
  onSortChange: (sort: DiscoverSortOption) => void;
  /**
   * 口径子集（2026-12-08 榜单页：只给 最热/最新 —— 精选是编辑池、兴趣是私人
   * 口味，都不是"榜"）。不传就是全局四档；顺序照传的渲染，分隔点自动补。
   */
  options?: readonly (readonly [DiscoverSortOption, string])[];
  /**
   * 排序文字之后的扩展位（发现页放「筛选」话题入口）。
   * 排序是"怎么看"，筛选是"看哪个范围"，一行排开、中间用细分隔线分开，
   * 没有扩展位时不渲染分隔线。
   */
  children?: ReactNode;
  childrenClassName?: string;
}

const OPTIONS: readonly [DiscoverSortOption, string][] = [
  ["featured", "精选"],
  ["interest", "兴趣"],
  ["hot", "最热"],
  ["latest", "最新"],
];

/*
 * 列表级全局排序（精选 · 兴趣 · 最热 · 最新）。
 *
 * 2026-11-26（第四轮）：从左侧筛选轨搬到分类 Tab 栏的右端。
 * 三个理由：
 *   1. 它服务的是"这一屏怎么看"，而 Tab 说明的是"我在哪个分类"——同一条水平线上
 *      一左一右，语义正好分得开；压在侧栏顶部反而让侧栏多出 60px 才轮到话题。
 *   2. 那 1200px 的 Tab 行右侧本来是空的，搬过去不占新空间，还让页首有了一条
 *      明确的"区域标题 → 列表工具"的线。
 *   3. 搬走之后左轨只剩话题，`话题筛选` 从 y≈260 提到 y≈190，一次能看到 11 个话题。
 *
 * 2026-12-07（IA 收敛）：定稿为全局排序条——展示顺序「精选 · 兴趣 · 最热 · 最新」，
 * 新增 `hot`（最热只管内容热度，由后端按点赞快照排序，见 discover.types.ts）。
 * `role="radiogroup"` + `role="radio"` 契约不变，键盘和测试照旧。
 */
export function DiscoverSortControl({
  sort,
  onSortChange,
  options,
  children,
  childrenClassName,
}: DiscoverSortControlProps) {
  const visible = options ?? OPTIONS;
  const sortClass = (active: boolean) =>
    cn(
      /* whitespace-nowrap（2026-12-22 移动端防竖排）：手机浏览器开了字体放大时，
         这一行的总宽会溢出容器，flex 默认把按钮压成一字宽、文字竖排（用户截图
         实测）。按钮不许折行、整条横向滚动——与分类 Tab 窄屏的横滚是同一套手法。 */
      "focus-ring shrink-0 whitespace-nowrap rounded-sm px-1.5 py-2 text-meta transition-colors lg:px-1 lg:py-1",
      active ? "font-semibold text-primary" : "text-muted-foreground hover:text-primary",
    );

  return (
    /* 滚动条不画出来：触控滚轮照常滚，只是不留一条灰杠。弹层（筛选 Modal）
       走 portal，不会被这里的 overflow 裁掉。 */
    <div className="flex min-w-0 items-center gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* 视觉上不再写「排序」二字：radiogroup 的 aria-label="排序" 已覆盖读屏，
          四个词自己会说话，前缀只是占视宽的冗余。 */}
      <div role="radiogroup" aria-label="排序" className="flex shrink-0 items-center gap-x-2">
        {visible.map(([value, label], index) => (
          <Fragment key={value}>
            {index > 0 ? (
              <span aria-hidden className="text-caption text-foreground-subtle">
                ·
              </span>
            ) : null}
            <button
              type="button"
              role="radio"
              aria-checked={sort === value}
              onClick={() => onSortChange(value)}
              className={sortClass(sort === value)}
            >
              {label}
            </button>
          </Fragment>
        ))}
      </div>
      {children ? (
        <div className={cn("flex shrink-0 items-center gap-3", childrenClassName)}>
          <div aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
          {children}
        </div>
      ) : null}
    </div>
  );
}
