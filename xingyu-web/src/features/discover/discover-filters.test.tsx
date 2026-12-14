import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { discoverApi } from "@/api/discover/discover.api";
import { topicsApi } from "@/api/topics/topics.api";
import { AuthProvider } from "@/features/auth/auth.store";
import { DiscoverPage } from "./pages/DiscoverPage";

vi.mock("@/api/discover/discover.api", () => ({ discoverApi: { getDiscover: vi.fn() } }));
vi.mock("@/api/topics/topics.api", () => ({
  /* 页面还会拉「话题下的创作者」右栏；不桩它，effect 里同步 TypeError
     会把整棵树卸载——表现为用例超时、排序条与列表一起消失。 */
  topicsApi: { getTopics: vi.fn(), getTopicCreators: vi.fn() },
}));
const discover = vi.mocked(discoverApi.getDiscover);
const topics = vi.mocked(topicsApi.getTopics);
const topicCreators = vi.mocked(topicsApi.getTopicCreators);
const article = (id: string) => ({ id, title: id, objectType: "ARTICLE" as const });

/*
 * 无限滚动哨兵：生产用 IntersectionObserver，测试里换成可控实例。
 * scrollToBottom() 显式把哨兵推入视口，替代以前的「加载更多」按钮点击。
 */
let onIntersect: IntersectionObserverCallback | null = null;
class ControllableIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    onIntersect = callback;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}
function scrollToBottom() {
  act(() => {
    onIntersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
}
function Location() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}
function renderPage(url = "/discover") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <DiscoverPage />
        <Location />
      </AuthProvider>
    </MemoryRouter>,
  );
}
/*
 * 2026-12-07 IA 收敛：话题筛选收进排序条右端的「筛选」Modal。
 * 打开弹窗 → 点话题 → 点选即关。
 */
async function pickTopic(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name: "按话题筛选" }));
  fireEvent.click(await screen.findByRole("button", { name }));
}
beforeEach(() => {
  vi.resetAllMocks();
  onIntersect = null;
  Object.defineProperty(globalThis, "IntersectionObserver", {
    writable: true,
    configurable: true,
    value: ControllableIntersectionObserver,
  });
  topicCreators.mockResolvedValue([]);
  topics.mockResolvedValue([
    { id: "t-design", slug: "design", name: "设计", contentCount: 3 },
    { id: "t-ai", slug: "ai", name: "AI", contentCount: 1 },
  ]);
  discover.mockResolvedValue({ items: [article("全部内容第一篇")], nextCursor: "all-next" });
});
/*
 * 热门栏 effect 与正文流共用 getDiscover（limit 5 vs 20），「最后一次调用」
 * 会在两者之间竞态；正文流的判定固定按 limit===20 过滤。
 */
const feedCalls = () =>
  discover.mock.calls.filter(([input]) => (input as { limit?: number } | undefined)?.limit === 20);

it("filters in place by topic and resets the previous list and cursor", async () => {
  renderPage();
  /* 裸 /discover 下「热门第 1 名」栏与主列表共用同一份 mock 数据。 */
  expect((await screen.findAllByText("全部内容第一篇"))[0]).toBeInTheDocument();
  discover.mockResolvedValueOnce({ items: [article("设计文章")], nextCursor: "design-next" });
  await pickTopic(/设计/);
  expect(await screen.findByText("设计文章")).toBeInTheDocument();
  expect(feedCalls().at(-1)?.[0]).toEqual({ limit: 20, topic: "design" });
  expect(screen.queryByText("全部内容第一篇")).not.toBeInTheDocument();
  /* 点选即关；触发器第一现场显示当前话题名。 */
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "按话题筛选" })).toHaveTextContent("设计");
  expect(screen.getByTestId("location")).toHaveTextContent("/discover?topic=design");
  discover.mockResolvedValueOnce({ items: [article("设计文章第二篇")], nextCursor: null });
  scrollToBottom();
  expect(await screen.findByText("设计文章第二篇")).toBeInTheDocument();
  expect(feedCalls().at(-1)?.[0]).toEqual({ limit: 20, topic: "design", cursor: "design-next" });
});
it("clears only the topic and keeps type from the URL", async () => {
  renderPage("/discover?topic=design&type=ARTICLE");
  await screen.findByText("全部内容第一篇");
  expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design", type: "ARTICLE" });
  await pickTopic("全部话题");
  await waitFor(() => expect(discover).toHaveBeenLastCalledWith({ limit: 20, type: "ARTICLE" }));
  expect(screen.getByTestId("location")).toHaveTextContent("/discover?type=ARTICLE");
  expect(screen.getByRole("button", { name: "按话题筛选" })).toHaveTextContent("筛选");
});
it("ignores an old load-more response after the topic changes", async () => {
  let resolveMore!: (value: Awaited<ReturnType<typeof discover>>) => void;
  renderPage();
  await screen.findAllByText("全部内容第一篇");
  discover.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveMore = resolve;
    }),
  );
  scrollToBottom();
  discover.mockResolvedValueOnce({ items: [article("AI内容")], nextCursor: null });
  await pickTopic(/AI/);
  await screen.findByText("AI内容");
  await act(async () => {
    resolveMore({ items: [article("旧筛选结果")], nextCursor: "stale" });
  });
  expect(screen.queryByText("旧筛选结果")).not.toBeInTheDocument();
  expect(screen.queryByTestId("load-more-sentinel")).not.toBeInTheDocument();
});
it("reports an empty filtered result instead of saying the community has no content", async () => {
  discover.mockResolvedValue({ items: [], nextCursor: null });
  renderPage("/discover?topic=design");
  expect(await screen.findByText("暂无符合筛选条件的内容")).toBeInTheDocument();
  expect(screen.queryByText("社区还在生长中")).not.toBeInTheDocument();
});

/*
 * 2026-12-14：`topic + 非文章类型` 不再被静默改写成「话题内文章」并抹掉 URL
 * 参数——页面口径显式按 ARTICLE 请求，同时给一条可读的说明与「清除话题」出口，
 * 用户的原始选择留在地址栏里。
 */
it("keeps a stale topic+type URL and explains the article-only scope", async () => {
  renderPage("/discover?topic=design&type=MOMENT");
  await screen.findByText(/话题只归类文章/);

  expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design", type: "ARTICLE" });
  expect(screen.getByTestId("location")).toHaveTextContent("/discover?topic=design&type=MOMENT");
  expect(screen.getByRole("button", { name: /清除话题/ })).toBeInTheDocument();
});
it("keeps content visible and reports topic loading failure inside the dialog", async () => {
  topics.mockRejectedValue(new Error("offline"));
  renderPage();
  expect((await screen.findAllByText("全部内容第一篇"))[0]).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "按话题筛选" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("话题暂时无法加载。");
});
it("switches to featured and keeps the topic", async () => {
  renderPage("/discover?topic=design");
  await screen.findByText("全部内容第一篇");
  fireEvent.click(screen.getByRole("radio", { name: "精选" }));
  await waitFor(() =>
    expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design", sort: "featured" }),
  );
  expect(screen.getByTestId("location")).toHaveTextContent("/discover?topic=design&sort=featured");
  expect(screen.getByRole("radio", { name: "精选" })).toHaveAttribute("aria-checked", "true");
});

it("asks the guest to log in for interest sort and keeps the topic", async () => {
  discover.mockImplementation(async (input) => {
    if (input?.sort === "interest") {
      throw new ApiError({
        type: "about:blank",
        status: 401,
        title: "请先登录",
        detail: "请先登录",
        code: "AUTH_REQUIRED",
      });
    }
    return { items: [article("全部内容第一篇")], nextCursor: null };
  });
  renderPage("/discover?topic=design");
  await screen.findByText("全部内容第一篇");
  fireEvent.click(screen.getByRole("radio", { name: "兴趣" }));
  expect(await screen.findByText("登录后查看兴趣相关")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "去登录" })).toHaveAttribute("href", "/login");
  expect(screen.getByTestId("location")).toHaveTextContent("/discover?topic=design&sort=interest");
  expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design", sort: "interest" });
});

it("sorts by hot and passes it to the backend", async () => {
  renderPage("/discover?topic=design");
  await screen.findByText("全部内容第一篇");
  fireEvent.click(screen.getByRole("radio", { name: "最热" }));
  await waitFor(() =>
    expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design", sort: "hot" }),
  );
  expect(screen.getByTestId("location")).toHaveTextContent("/discover?topic=design&sort=hot");
  expect(screen.getByRole("radio", { name: "最热" })).toHaveAttribute("aria-checked", "true");
});

/*
 * 弹窗里全部话题一次铺开（不再有「更多话题（N）」折叠）；0 条的话题沉在
 * 活跃话题后面，计数不渲染。排序口径沿用旧侧栏：lastPublishedAt 倒序。
 */
it("lists every topic in the dialog, zero-content ones sunk to the end", async () => {
  topicCreators.mockResolvedValue([]);
  topics.mockResolvedValue([
    { id: "t-empty", slug: "ai", name: "AI", contentCount: 0 },
    { id: "t-old", slug: "old", name: "旧话题", contentCount: 2, lastPublishedAt: "2026-10-01T00:00:00Z" },
    { id: "t-live", slug: "tech", name: "技术", contentCount: 11, lastPublishedAt: "2026-11-12T13:03:32Z" },
    { id: "t-14", slug: "topic-14", name: "话题14", contentCount: 1 },
  ]);
  renderPage();
  await screen.findAllByText("全部内容第一篇");
  fireEvent.click(screen.getByRole("button", { name: "按话题筛选" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByRole("button", { name: /话题14/ })).toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: "更多话题（2）" })).not.toBeInTheDocument();
  const tech = within(dialog).getByRole("button", { name: /技术/ });
  const ai = within(dialog).getByRole("button", { name: "AI" });
  expect(tech.compareDocumentPosition(ai) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(tech).getByText("11")).toBeInTheDocument();
  expect(within(ai).queryByText("0")).not.toBeInTheDocument();
});

/*
 * 弹窗内模糊搜索（2026-12-08）：子串 / 子序列（城步→城市散步）/ slug（TECH→技术）
 * 大小写不敏感；搜索中隐藏「全部话题」复位行、显示空态；清空（含纯空白）恢复
 * 全量；回车选中第一个命中并即关；关闭弹窗清空搜索词。
 */
it("fuzzy-searches topics in the dialog and Enter picks the first hit", async () => {
  topicCreators.mockResolvedValue([]);
  topics.mockResolvedValue([
    { id: "t-1", slug: "tech", name: "技术", contentCount: 11 },
    { id: "t-2", slug: "city-stroll", name: "城市散步", contentCount: 12 },
    { id: "t-3", slug: "design", name: "设计", contentCount: 3 },
  ]);
  renderPage();
  await screen.findAllByText("全部内容第一篇");
  fireEvent.click(screen.getByRole("button", { name: "按话题筛选" }));
  const dialog = screen.getByRole("dialog");
  const input = within(dialog).getByRole("textbox", { name: "搜索话题" });

  /* 子序列：按字序跳着打也命中，其余话题被过滤、复位行隐藏。 */
  fireEvent.change(input, { target: { value: "城步" } });
  expect(within(dialog).getByRole("button", { name: /城市散步/ })).toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: /技术/ })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: "全部话题" })).not.toBeInTheDocument();

  /* slug + 大小写不敏感。 */
  fireEvent.change(input, { target: { value: "TECH" } });
  expect(within(dialog).getByRole("button", { name: /技术/ })).toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: /城市散步/ })).not.toBeInTheDocument();

  /* 无命中给空态，而不是空白列表。 */
  fireEvent.change(input, { target: { value: "不存在" } });
  expect(within(dialog).getByText(/没有匹配「不存在」/)).toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: /技术/ })).not.toBeInTheDocument();

  /* 纯空白视同清空：恢复全量与复位行。 */
  fireEvent.change(input, { target: { value: "   " } });
  expect(within(dialog).getByRole("button", { name: "全部话题" })).toBeInTheDocument();

  /* 回车 = 选第一个命中项，点选即关。 */
  fireEvent.change(input, { target: { value: "设计" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(discover).toHaveBeenLastCalledWith({ limit: 20, topic: "design" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  /* 关闭即清空搜索词：下次打开是干净的全量列表。 */
  fireEvent.click(screen.getByRole("button", { name: "按话题筛选" }));
  const reopened = screen.getByRole("textbox", { name: "搜索话题" });
  expect(reopened).toHaveValue("");
  expect(screen.getByRole("button", { name: "全部话题" })).toBeInTheDocument();
});
