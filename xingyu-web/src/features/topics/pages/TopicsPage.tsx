import { DiscoverPage } from "@/features/discover/pages/DiscoverPage";

/*
 * 榜单页（2026-12-08 二次改版）。
 *
 * 第一版（文章热榜 Top10 + 动态热榜 Top6 + 话题目录 chips）被用户推翻：
 * "算了，榜单就不要话题了，直接沿用文章 Tab 的东西"。于是这一页不再自创任何
 * 结构——整页复用发现流（DiscoverPage）：全量排序条（精选·兴趣·最热·最新）、
 * 话题筛选 Modal、DiscoverListItem 列表、加载更多，全部照搬。
 *
 * 与「文章」Tab 的唯一区别是口径：
 *   /topics              → 无 type，混合流（文章+动态+系列同场，类型徽章照常）；
 *   /discover?type=ARTICLE → 纯文章，徽章隐藏。
 *
 * 第一版组件的去向：RankList 与话题目录已删除（连同其测试）；`sort=hot`
 * 的后端快照口径仍在（发现流的最热选项继续走它），没有成为死代码。
 *
 * 2026-12-08 补：用户复看后说"这个榜单有榜单的样子吗"——数据流不动，渲染层
 * 切 `variant="ranking"`：榜行（名次 + 紧凑行 + 右侧赞数），Top 3 强调。
 */
export function TopicsPage() {
  return (
    <DiscoverPage
      title="榜单"
      description="社区里正在被阅读与讨论的内容。"
      variant="ranking"
    />
  );
}
