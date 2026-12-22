import type { ReactNode } from "react";
import { DiscoverTabs } from "./DiscoverTabs";
// 吸顶样式（`.discover-tabs-bar`）跟着这个共用页首走：系列/话题/创作者三页不经过
// DiscoverPage，样式表如果只在那边 import，这三页的 Tab 栏就粘不住。
import "../discover.css";

/*
 * 发现、系列、话题、创作者共用的页首。
 * 标题和分类导航的 DOM 与间距只在这里定义，四页切换时它们落在同一位置。
 * 侧栏和列表放在 children 里，不能把导航再包进某一列。
 *
 * 2026-11-26（一）视觉统一：不再用 `text-3xl font-bold` + `slate` 系列，全部走
 * tokens.css 的语义色，蓝只出现在眉题（`--accent-strong`）上。
 *
 * 2026-11-26（二）去掉可见标题区：这四页的身份由外壳导航的「发现」和下方选中的
 * 分类 Tab 共同说明，再写一遍 h1 + 一句导语，等于在首屏最贵的 100px 里说第三次
 * 同一件事（实测 1912 下省 102px，首条内容提到 y≈220）。所以标题区整体收进
 * `sr-only`：`h1` 与导语都还在（路由、面包屑、读屏、搜索摘要照旧取得到），只是
 * 视觉上不占位。四页统一收，是为了在 Tab 之间切换时内容起点不再上下跳 100px。
 *
 * 2026-11-26（三）`md:-mt-3`：外壳 `main` 的 `py-8`（36px）+ 页首再垫一层曾是 72px；
 * 去掉页首那层后仍剩 36px 死白（没有标题，这 36px 什么也没承载）。再往上收 13.5px
 * 到约 22px：Tab 栏贴近页首但不是贴着 header 的 1px 线，仍留得住"页首"的呼吸。
 * 四页同时收，切 Tab 时不动。窄屏 `py-6`（24px）本来就紧，不再往上收。
 *
 * 2026-12-02（三-补）改成 `-mt-6 md:-mt-8`，把 `main` 的上内边距吃干净：
 * 上一条留下的那 21px（窄屏 24px）在 Tab 栏变成常驻条之后就说不通了——它既不属于
 * header 也不属于内容，滚动时 Tab 栏还得先往上滑这一段才钉住。现在 Tab 栏一进页面
 * 就站在它吸顶后的位置，滚动零位移，首屏也多出 21px 给内容。
 *
 * 为什么不在这个位置补「发现」标题 + 导语：四页共用这个页首，加一次要四页一起加，
 * 每页多约 70px；而「我在哪」已经由主导航高亮的「发现」和选中的分类 Tab 说了两遍，
 * 标题是第三遍。`title` / `description` 仍在（`sr-only`），路由标题、面包屑、读屏、
 * 搜索摘要都取得到；要改成可见也只是一行的事。
 *
 * 2026-11-26（四）`actions` 槽：分类 Tab 右端放列表级工具（发现页的排序）。
 * 只在 `lg` 起绝对定位到这一行右端——`top-0` + 和 Tab 同样的 `py-2.5` 让两者
 * 文字基线自然对齐，且 1200px 行的右半边本来是空的。`<lg` 时它退回 Tab 下方
 * 一行（分类 Tab 在窄屏可能横滚，绝对定位会压住它）。
 *
 * 2026-12-02（五）Tab 栏吸顶：`.discover-tabs-bar` 把分类 Tab 和 `actions` 包成
 * 一块贴住外壳 header 下沿的常驻条（样式见 `discover.css`）。包进来而不是只给
 * nav 加 sticky，是为了让排序跟着一起留在视野里——它俩本来就在同一条水平线上，
 * 只粘一半会在滚动后留下一行右半边空着的 Tab。
 *
 * 注意 `sr-only` 标题块之后紧跟的就是这条吸顶栏：页首第一块仍然是分类 Tab，
 * 只是外面多了一层定位容器（`discover-page.test.tsx` 按这个结构断言）。
 *
 * 宽度仍然刻意窄一档：`1200` 而不是 `--reading-frame` 的 1440。实测 1912 视口
 * 下侧栏 273 + 栏距 32 + 列表 891 —— 891 正好是"标题 + 两行摘要"的舒适行宽；
 * 拉到 1440 会得到 1060 的行宽，标题和摘要会散成两行半。代价是跨页切换时内容
 * 比文章页多 120px 边距，这是列表页与阅读面不同构的取舍。
 */
export function DiscoverFrame({
  title,
  description,
  actions,
  contentClassName,
  children,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  /**
   * 分类 Tab 与正文之间的间距。默认 `mt-8`。
   * 创作者页筛选条贴着 Tab 吸顶，传 `mt-0` 去掉中间那道白缝。
   */
  contentClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative mx-auto -mt-6 w-full text-primary md:-mt-8">
      {/* 标题只留语义：视觉上页首第一块是分类 Tab。 */}
      <div className="sr-only">
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {/* 吸顶栏：分类 Tab + 列表级工具，贴住外壳 header 下沿。 */}
      <div className="discover-tabs-bar">
        <div className="relative">
          <DiscoverTabs />
          {actions ? (
            <div className="mt-3 flex items-center pb-2.5 lg:absolute lg:inset-y-0 lg:right-0 lg:mt-0 lg:pb-0">
              {actions}
            </div>
          ) : null}
        </div>
      </div>
      <div className={contentClassName ?? "mt-6"}>{children}</div>
    </div>
  );
}
