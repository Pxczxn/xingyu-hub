import { useEffect, useState } from "react";
import { topicsApi } from "@/api/topics/topics.api";
import type { TopicSummary } from "@/api/topics/topics.types";
import { PageState } from "@/components/shared/PageState";
import { DiscoverFrame } from "@/features/discover/components/DiscoverFrame";
import { TopicCard } from "@/features/topics/components/TopicCard";

/*
 * 话题目录页（2026-12-08 P1 IA 收敛）——`/topics` 的正主回来了。
 *
 * 路径史：`/topics` 先是话题广场，2026-12-08 上午被榜单页借用（用户拍板"直接
 * 沿用文章 Tab 的东西"），同日 P1 收敛时榜单搬去 `/rank`，本页把路径还给话题。
 * 恢复它的直接动机：`/topics/:slug` 详情页的目录入口当时已经断掉——「探索话题」
 * 面板的「查看全部话题」、话题详情页的「去话题广场」都指向 `/topics`，而那里
 * 站着的是榜单。
 *
 * 与旧话题广场（TopicDiscoverySection，2026-12-08 上午删除）的差别：不再挂发现
 * Tab（话题不是五个 Tab 之一），只作为目录存在——三处入口（探索话题面板、
 * 话题详情页、首页热门话题面板）都指向这里。第一版不做关注交互（详情页可关注），
 * TopicCard 的关注控件在 following=null 时不渲染，是它文档里写明的游客形态。
 */

export function TopicsDirectoryPage() {
  const [phase, setPhase] = useState<"loading" | "error" | "ready">("loading");
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setPhase("loading");
    topicsApi
      .getTopics()
      .then((data) => {
        if (!active) return;
        setTopics(data);
        setPhase("ready");
      })
      .catch(() => {
        if (!active) return;
        setPhase("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <DiscoverFrame title="话题" description="社区里的全部话题，点进任何一个看它的文章与创作者。">
      {phase === "loading" ? (
        <PageState kind="loading" />
      ) : phase === "error" ? (
        <div className="flex flex-col items-start gap-3">
          <PageState kind="error" title="无法加载话题" />
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="focus-ring rounded-sm text-meta text-accent-strong hover:underline"
          >
            重新加载
          </button>
        </div>
      ) : topics.length === 0 ? (
        <PageState
          kind="empty"
          title="还没有话题"
          description="作者给文章挂上第一个话题后，它会出现在这里。"
        />
      ) : (
        /*
         * 目录按服务端给的顺序渲染——客户端不重排（与榜单同一纪律：顺序是
         * 服务端的口径，前端擅自重排会让两处看到的目录不一致）。
         */
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((topic) => (
            <TopicCard key={topic.id} topic={topic} />
          ))}
        </ul>
      )}
    </DiscoverFrame>
  );
}
