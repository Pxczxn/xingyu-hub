import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppLayout } from "@/layouts/AppLayout";
import { HomeFeedTabs, type HomeFeedTab } from "@/features/home/components/HomeFeedTabs";
import { DiscoverTabs } from "@/features/discover/components/DiscoverTabs";
import { GalaxyTabs, type GalaxyTab } from "@/features/galaxies/components/GalaxyTabs";
import { GalaxyTile } from "@/features/galaxies/components/GalaxyTile";
import { TopicCard } from "@/features/topics/components/TopicCard";
import { ContentCard } from "@/components/shared/ContentCard";
import { underlineTabClassName } from "@/components/ui/underline-tabs";
import { resetChatSocketDouble } from "@/features/chat/chat-socket.test-double";

vi.mock("@/features/chat/chat-socket.context", async () => {
  const actual = await vi.importActual<typeof import("@/features/chat/chat-socket.context")>(
    "@/features/chat/chat-socket.context",
  );
  const double = await import("@/features/chat/chat-socket.test-double");
  return { ...actual, useChatSocket: double.chatSocketValue };
});

vi.mock("@/api/notifications/notifications.api", () => ({
  notificationsApi: { getUnreadCount: vi.fn(async () => 0) },
}));

vi.mock("@/api/users/users.api", () => ({
  usersApi: { getMyProfile: vi.fn() },
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: () => ({ isAuthenticated: false, user: null, logout: vi.fn() }),
}));

function FeedTabs() {
  const [value, setValue] = useState<HomeFeedTab>("recommend");
  return <HomeFeedTabs value={value} onChange={setValue} />;
}

function Galaxy() {
  const [value, setValue] = useState<GalaxyTab>("explore");
  return <GalaxyTabs value={value} onChange={setValue} />;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetChatSocketDouble();
});

describe("Phase 2.1 surface", () => {
  it("sizes the header, search and create control from the shared scale", async () => {
    const user = userEvent.setup();
    const tokens = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
    expect(tokens).toContain("--shell-header-height: 4rem");

    render(
      <MemoryRouter>
        <AppLayout />
      </MemoryRouter>,
    );

    expect(screen.getByRole("banner").className).toContain("h-[var(--shell-header-height)]");
    const nav = screen.getByRole("navigation", { name: "主导航" });
    expect(nav.className).toContain("gap-1");
    expect(nav.className).toContain("lg:flex");

    const search = screen.getByRole("searchbox", { name: "搜索" });
    expect(search.className).toContain("h-10");
    expect(search.closest("form")?.className).toContain("md:block");
    expect(search.closest("form")?.className).toContain("w-[clamp(240px,35vw,480px)]");

    const create = screen.getByRole("link", { name: "创作" });
    expect(create.className).toContain("h-10");
    expect(create.className).toContain("sm:inline-flex");

    const menu = screen.getByRole("button", { name: "打开导航菜单" });
    expect(menu.className).toContain("h-11");
    expect(menu.className).toContain("lg:hidden");

    await user.click(menu);

    const sheetSearch = screen.getAllByRole("searchbox", { name: "搜索" }).find((node) =>
      node.className.includes("h-11"),
    );
    expect(sheetSearch).toBeTruthy();

    const home = screen.getAllByRole("link", { name: "首页" }).find((node) =>
      node.className.includes("h-11"),
    );
    expect(home?.className).toContain("h-11");
    expect(home?.closest("nav")?.className).toContain("space-y-2");

    const sheetCreate = screen.getAllByRole("link", { name: "创作" }).find((node) =>
      node.className.includes("w-full"),
    );
    expect(sheetCreate?.className).toContain("h-11");
  });

  it("keeps home, galaxy and discover categories on the same underline tabs", () => {
    const tree = render(
      <MemoryRouter initialEntries={["/discover?type=ARTICLE"]}>
        <FeedTabs />
        <DiscoverTabs />
        <Galaxy />
      </MemoryRouter>,
    );

    const home = screen.getByRole("tab", { name: "推荐" });
    const galaxy = screen.getByRole("tab", { name: "探索星系" });
    for (const tab of [home, galaxy]) {
      expect(tab.className).toContain("border-b-2");
      expect(tab.className).toContain("px-4");
      expect(tab.className).toContain("py-2.5");
      expect(tab.className).toContain("font-semibold");
      expect(tab.className).toContain("border-primary");
    }
    expect(underlineTabClassName(true)).toContain("border-primary");

    /*
     * 2026-11-26：发现分类从"浅蓝胶囊"并入同一套下划线 Tab。
     * 胶囊版与侧栏排序控件同形同色，页面上出现两排等重的导航；分类是区域级
     * 导航，应当和首页/星系同一种指示。断言因此改成下划线契约。
     * 2026-12-07 IA：推荐 Tab 撤销（与文章同源流），/discover 根路径不再有
     * 高亮 Tab；文章 Tab 挂 ?type=ARTICLE。
     * 2026-12-14：榜单 Tab 上线（/rank）——它此前没有任何入口，且高亮被错算
     * 成「文章」。这里同时钉住"榜单点亮榜单、文章点亮文章"。
     */
    const discover = screen.getByRole("link", { name: "文章" });
    expect(discover.getAttribute("aria-current")).toBe("page");
    expect(discover.className).toContain("border-b-2");
    expect(discover.className).toContain("border-primary");
    expect(discover.className).not.toContain("rounded-full");
    expect(discover.className).not.toContain("bg-blue-50");
    const ranking = screen.getByRole("link", { name: "榜单" });
    expect(ranking.getAttribute("aria-current")).toBeNull();
    expect(ranking.getAttribute("href")).toBe("/rank");
    expect(ranking.className).toContain("border-transparent");

    tree.unmount();

    /*
     * 每个落点各点亮自己的 Tab。
     *
     * 用「每次独立挂载 + unmount」而不是 `rerender`：`MemoryRouter` 的
     * initialEntries 只在挂载时生效，同一个 Router 实例 rerender 会把地址栏
     * 留在第一次的路径上。旧版这条测试正是这么写的，于是后面的断言其实一直
     * 在检查 /discover?type=ARTICLE（并且一直"通过"），/rank 的错算因此没被
     * 任何测试抓到。
     */
    const cases = [
      ["/rank", "榜单"],
      ["/series", "星册"],
      ["/creators", "创作者"],
      ["/events", "活动"],
    ] as const;
    for (const [path, label] of cases) {
      const at = render(
        <MemoryRouter initialEntries={[path]}>
          <DiscoverTabs />
        </MemoryRouter>,
      );
      const current = screen.getByRole("link", { current: "page" });
      expect(current).toHaveTextContent(label);
      expect(current.className).toContain("border-b-2");
      expect(current.className).toContain("border-primary");
      expect(current.className).not.toContain("rounded-full");
      at.unmount();
    }

    /*
     * /topics 与 /topics/:slug 是话题目录/详情：它们是筛选结果的容器，不是
     * 一个分类，所以不点亮任何 Tab。
     */
    const directory = render(
      <MemoryRouter initialEntries={["/topics"]}>
        <DiscoverTabs />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { current: "page" })).toBeNull();
    directory.unmount();
  });

  it("uses the shared card radius on topic, galaxy and content cards", () => {
    render(
      <MemoryRouter>
        <ul>
          <TopicCard topic={{ id: "t1", slug: "design", name: "设计" }} />
        </ul>
        <GalaxyTile
          galaxy={{
            id: "g1",
            slug: "xingyu",
            name: "星语",
            official: true,
            memberCount: 3,
            joinMode: "OPEN",
          }}
        />
        <ContentCard item={{ id: "c1", objectType: "ARTICLE", title: "一篇文章" }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("article").className).toContain("rounded-card");
    /* 话题卡用「边框 + 底色」表达 hover：它排在一列里，阴影会让列表发吵。
       hover:shadow-md 是 ContentCard 的做法，在下面单独断言。 */
    expect(screen.getByRole("article").className).toContain("hover:bg-surface-sunken");
    expect(screen.getByRole("link", { name: /星语/ }).className).toContain("rounded-card");
    expect(screen.getByText("一篇文章").closest(".rounded-card")?.className).toContain(
      "hover:shadow-md",
    );
  });
});
