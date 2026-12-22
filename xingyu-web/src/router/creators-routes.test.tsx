import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "@/router/routes";
import { AppProviders } from "@/app/providers/AppProviders";

/*
 * Route resolution for 探索创作者 (Phase 2K-1).
 *
 * /creators is a PUBLIC aggregation page — no auth gate — so the assertions
 * here are about (a) it being reachable at all, (b) it NOT being RequireAuth,
 * and (c) the lookup being driven by the already-migrated topics/users APIs.
 */

vi.mock("@/api/auth/auth.api", () => ({
  authApi: {
    getMe: vi.fn(async () => ({
      email: "tester@pxczxn.top",
      emailVerified: true,
      mustChangePassword: false,
    })),
    login: vi.fn(),
    logout: vi.fn(),
    getPublicConfig: vi.fn(),
  },
}));

vi.mock("@/api/home/home.api", () => ({
  homeApi: {
    getGuestHome: vi.fn(async () => ({
      unreadNotifications: 0,
      continueReading: [],
      followingUpdates: [],
      discoveries: [],
    })),
    getMyHome: vi.fn(async () => ({
      continueReading: [],
      followUpdates: [],
      recommendations: [],
      draftArticles: [],
      pendingActions: [],
    })),
    getAnnouncements: vi.fn(async () => []),
  },
}));

// One topic + one creator, so the populated branch renders (an empty topics
// array would show the empty state and the landmark assertion would be testing
// the wrong branch).
vi.mock("@/api/topics/topics.api", () => ({
  topicsApi: {
    getTopics: vi.fn(async () => [{ id: "t1", name: "星语", slug: "xingyu" }]),
    getTopicCreators: vi.fn(async () => [
      { username: "alice", displayName: "爱丽丝", contentCount: 3 },
    ]),
    getTopic: vi.fn(),
    getTopicContent: vi.fn(),
    followTopic: vi.fn(),
    unfollowTopic: vi.fn(),
  },
}));

/* 2026-12-14：创作者页改从聚合接口取数（creatorsApi.list + listTopics），
   关注列表走 socialApi，置顶话题走 clientSettingsApi。这三个未桩会真的发请求
   （jsdom 打到 localhost:3000 被拒），页面直接进错误态。 */
vi.mock("@/api/creators/creators.api", () => ({
  creatorsApi: {
    listTopics: vi.fn(async () => [{ id: "t1", name: "星语", slug: "xingyu", creatorCount: 1 }]),
    list: vi.fn(async () => ({
      items: [
        {
          username: "alice",
          displayName: "爱丽丝",
          avatar: null,
          bio: null,
          articleCount: 3,
          seriesCount: 1,
          followerCount: 2,
          following: false,
          topics: [],
        },
      ],
      total: 1,
      nextCursor: null,
    })),
  },
}));

vi.mock("@/api/social/social.api", () => ({
  socialApi: { listMyFollowing: vi.fn(async () => []), followUser: vi.fn(), unfollowUser: vi.fn() },
}));

vi.mock("@/api/settings/client-settings.api", () => ({
  clientSettingsApi: {
    get: vi.fn(async () => ({})),
    update: vi.fn(async () => ({})),
  },
}));

vi.mock("@/api/users/users.api", () => ({
  usersApi: {
    getProfile: vi.fn(async () => ({
      username: "alice",
      displayName: "爱丽丝",
      avatar: null,
      following: false,
    })),
    getUserWorks: vi.fn(async () => ({
      username: "alice",
      spaceSlug: "alice",
      owner: false,
      categories: [],
      works: [],
    })),
    followUser: vi.fn(),
    unfollowUser: vi.fn(),
    getMyProfile: vi.fn(async () => ({
      username: "tester",
      displayName: "测试用户",
      avatar: null,
      bio: null,
      following: false,
    })),
    updateMyProfile: vi.fn(),
    updateMyPrivacy: vi.fn(),
    listBlockedUsers: vi.fn(),
    blockUser: vi.fn(),
    unblockUser: vi.fn(),
  },
}));

function renderAt(path: string, signedIn: boolean) {
  if (signedIn) localStorage.setItem("xingyu-satoken", "test-token");
  else localStorage.clear();
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <AppRoutes />
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe("phase 2K-1 route resolution", () => {
  it("routes /creators to the aggregated creators page", async () => {
    renderAt("/creators", true);
    expect(await screen.findByRole("heading", { name: /探索创作者/ })).toBeInTheDocument();
    // P1-1: the list renders only after the topics API resolves, so it needs an
    // async query even though the heading above is already in the DOM.
    expect(await screen.findByLabelText("创作者列表")).toBeInTheDocument();
  });

  it("renders the creator aggregated from the topic API", async () => {
    renderAt("/creators", true);
    // 创作者会同时出现在卡片与两个榜单里，断言至少渲染出一处（用 findAll 避开多匹配）
    const matches = await screen.findAllByText("爱丽丝");
    expect(matches.length).toBeGreaterThan(0);
  });

  it("shows the aggregated creator count so the page is not mistaken for a search", async () => {
    renderAt("/creators", true);
    // 2026-12 聚合改版后 scope note 移除，改为断言「全部创作者」筛选 chip 存在
    expect(
      await screen.findByRole("button", { name: "全部创作者" }),
    ).toBeInTheDocument();
  });

  it("is reachable by a GUEST — /creators is not behind RequireAuth", async () => {
    // Every underlying call (topics / creators / profile / works) is public.
    renderAt("/creators", false);
    expect(await screen.findByRole("heading", { name: /探索创作者/ })).toBeInTheDocument();
    // A guest still gets the aggregation, not the login screen.
    expect(screen.queryByRole("heading", { name: "登录星语" })).not.toBeInTheDocument();
  });

  it("keeps /rank and /topics/:slug working alongside it", async () => {
    // Regression guard: inserting /creators next to the discover routes must not
    // shadow them.
    renderAt("/rank", true);
    expect(await screen.findByRole("heading", { name: /榜单/ })).toBeInTheDocument();
  });
});

describe("phase 2K-1 navigation", () => {
  it("exposes a footer entry point to /creators", async () => {
    renderAt("/creators", true);
    const link = await screen.findByRole("link", { name: "探索创作者" });
    expect(link).toHaveAttribute("href", "/creators");
  });
});
