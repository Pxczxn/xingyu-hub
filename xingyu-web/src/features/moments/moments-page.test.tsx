import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { momentsApi } from "@/api/moments/moments.api";
import { interactionsApi } from "@/api/interactions/interactions.api";
import { ApiError } from "@/api/client";
import { useAuth } from "@/features/auth/auth.store";
import { MomentsPage } from "./pages/MomentsPage";

vi.mock("@/api/moments/moments.api", () => ({
  momentsApi: {
    list: vi.fn(),
    create: vi.fn(),
    getById: vi.fn(),
    update: vi.fn(),
    trash: vi.fn(),
    listMine: vi.fn(),
  },
}));

vi.mock("@/api/interactions/interactions.api", () => ({
  interactionsApi: {
    like: vi.fn(),
    unlike: vi.fn(),
    getLikeCount: vi.fn(),
    getLikeStatus: vi.fn(),
  },
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: vi.fn(),
}));

/*
 * 分栏阅读（2026-12-08）：右栏面板渲染 ArticleInteractions + CommentSection，
 * 两者各自拉取互动/评论接口。本套件只测「选中 → 面板出现」这条MomentsPage
 * 自己的链路，子组件与 MOMENT 的集成已由 moment-detail-page.test.tsx 覆盖，
 * 这里 stub 成带 testid 的标记，测试保持快速且确定。
 */
vi.mock("@/features/article/components/CommentSection", () => ({
  CommentSection: ({ objectId }: { objectId: string }) => (
    <div data-testid={`comments-${objectId}`}>评论区</div>
  ),
}));
vi.mock("@/features/article/components/ArticleInteractions", () => ({
  ArticleInteractions: ({ objectId }: { objectId: string }) => (
    <div data-testid={`interactions-${objectId}`}>互动区</div>
  ),
}));

const mocked = vi.mocked(momentsApi);
const mockedInteractions = vi.mocked(interactionsApi);
const mockedAuth = vi.mocked(useAuth);

const VIEW = {
  id: "m-1",
  body: "今晚看见流星",
  authorId: "user-a",
  createdAt: "2026-09-24T16:43:08Z",
};

/* The feed endpoint fills these; the single-moment one leaves them null. */
const COUNTED = { ...VIEW, likeCount: 5, commentCount: 2, liked: false };

function guestAuth() {
  mockedAuth.mockReturnValue({
    status: "unauthenticated",
    user: null,
    token: null,
    isAuthenticated: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  });
}

function signedInAuth() {
  mockedAuth.mockReturnValue({
    status: "authenticated",
    user: { email: "a@pxczxn.top", emailVerified: true },
    token: "tok",
    isAuthenticated: true,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  });
}

function renderFeed() {
  return render(
    <MemoryRouter initialEntries={["/moments"]}>
      <Routes>
        <Route path="/moments" element={<MomentsPage />} />
        <Route path="/moments/:id" element={<div data-testid="detail-page" />} />
        <Route path="/login" element={<div data-testid="login-page">登录星语</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  guestAuth();
  /* 宽屏会默认选中第一条，右栏 `MomentDetailPanel` 随即调 getById。
     未桩的 mock 返回 undefined，`.then` 直接把整棵树炸掉 —— 之后所有查询都超时。 */
  mocked.getById.mockResolvedValue(VIEW);
});

describe("MomentsPage", () => {
  it("shows loading while the feed request is in flight", () => {
    mocked.list.mockReturnValue(new Promise(() => {}));
    renderFeed();
    expect(screen.getByTestId("page-state-loading")).toBeInTheDocument();
  });

  it("shows an empty feed", async () => {
    mocked.list.mockResolvedValue([]);
    renderFeed();
    expect(await screen.findByText("暂时还没有此刻")).toBeInTheDocument();
  });

  it("shows an error state", async () => {
    mocked.list.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "系统繁忙，请稍后再试",
        status: 500,
        detail: "系统繁忙，请稍后再试",
        code: "INTERNAL_ERROR",
      }),
    );
    renderFeed();
    expect(await screen.findByTestId("page-state-error")).toBeInTheDocument();
  });

  it("renders public feed body and time without a raw author id", async () => {
    mocked.list.mockResolvedValue([VIEW]);
    renderFeed();
    expect(await screen.findByText("今晚看见流星")).toBeInTheDocument();
    expect(document.querySelector(`time[datetime="${VIEW.createdAt}"]`)).toBeInTheDocument();
    expect(screen.queryByText("user-a")).not.toBeInTheDocument();
    expect(screen.queryByText("转发")).not.toBeInTheDocument();
    expect(screen.queryByText("浏览量")).not.toBeInTheDocument();
    expect(screen.queryByText("bookmark")).not.toBeInTheDocument();
  });

  /*
   * Batch 14 — the time is an AGE, not a timestamp.
   *
   * The card used to print `toLocaleString("zh-CN")`, i.e. `2026/09/24 16:43:08`
   * on every row: 19 characters, seconds included. `title` carries the exact
   * value, so nothing is lost — it just stops competing with the body.
   *
   * The assertions read `title` rather than the visible age on purpose: the age
   * is computed from `Date.now()`, and asserting `"2 天前"` would start failing
   * the moment the fixture ages past a boundary. `title` is a pure function of
   * `createdAt`, so it is stable forever.
   */
  it("shows a coarse age with the exact instant in the title attribute", async () => {
    mocked.list.mockResolvedValue([VIEW]);
    renderFeed();
    const time = await waitFor(() => {
      const found = document.querySelector(`time[datetime="${VIEW.createdAt}"]`);
      expect(found).not.toBeNull();
      return found as HTMLTimeElement;
    });
    expect(time.getAttribute("title")).toBe("2026/09/25 00:43");
    expect(time.textContent).not.toContain(":");
  });

  /*
   * The action row. Before batch 14 the whole card was one `<Link>`, so there
   * was nowhere for a like button to live — a reader who wanted to respond had
   * to open the moment first, and a guest had no route from "I like this" to
   * "here is how". The counts now arrive with the list (one batched query
   * server-side), which is why the buttons can show them without a request
   * each.
   */
  it("renders the batched counts in an action row", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([COUNTED]);
    renderFeed();
    expect(await screen.findByRole("button", { name: "5 次点赞" })).toBeInTheDocument();
    // 纯数字（2026-12-08）：「评论」字样换成计数，评论钮同时是右栏选中的入口。
    expect(screen.getByRole("button", { name: "2 条评论" })).toBeInTheDocument();
    expect(mockedInteractions.getLikeCount).not.toHaveBeenCalled();
  });

  it("likes optimistically and rolls back the snapshot when the call fails", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([COUNTED]);
    /* A deferred promise, so the test can observe the intermediate state.
       With an immediately-rejecting mock the rollback can land in the same
       tick as the optimistic write, and the assertion on `6` would be racing
       the failure rather than observing the optimistic half. */
    let reject!: (reason: unknown) => void;
    mockedInteractions.like.mockReturnValue(
      new Promise<void>((_resolve, rej) => {
        reject = rej;
      }),
    );
    renderFeed();
    const button = await screen.findByRole("button", { name: "5 次点赞" });
    fireEvent.click(button);

    // The count moves BEFORE the request settles — that is the optimistic half.
    await waitFor(() => expect(button).toHaveAttribute("aria-label", "6 次点赞"));
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(mockedInteractions.like).toHaveBeenCalledWith("MOMENT", "m-1");

    // ...and returns to the SNAPSHOT when it rejects, not to `6 - 1` recomputed.
    reject(new Error("network"));
    await waitFor(() => expect(button).toHaveAttribute("aria-label", "5 次点赞"));
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(mockedInteractions.unlike).not.toHaveBeenCalled();
  });

  it("unlikes a moment that is already liked", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([{ ...COUNTED, liked: true }]);
    mockedInteractions.unlike.mockResolvedValue(undefined);
    renderFeed();
    const button = await screen.findByRole("button", { name: "5 次点赞" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-label", "4 次点赞"));
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(mockedInteractions.unlike).toHaveBeenCalledWith("MOMENT", "m-1");
    expect(mockedInteractions.like).not.toHaveBeenCalled();
  });

  it("sends a guest to login instead of a like button", async () => {
    mocked.list.mockResolvedValue([COUNTED]);
    renderFeed();
    const link = await screen.findByRole("link", { name: /5 次点赞，登录后可以点赞/ });
    expect(link).toHaveAttribute("href", "/login?returnTo=%2Fmoments");
    expect(screen.queryByRole("button", { name: "5 次点赞" })).not.toBeInTheDocument();
  });

  it("does not teach moment rules on the plaza", async () => {
    mocked.list.mockResolvedValue([]);
    renderFeed();
    await screen.findByRole("heading", { name: "此刻" });
    expect(screen.queryByRole("heading", { name: "关于此刻" })).not.toBeInTheDocument();
    expect(screen.queryByText(/分钟内可编辑/)).not.toBeInTheDocument();
    // 分栏右栏在空 feed + 未选中时是占位卡（aside 的隐式角色是 complementary）。
    expect(screen.getByText(/从左侧选择一条此刻/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "我的此刻" })).not.toBeInTheDocument();
  });

  it("links signed-in readers to their own moments from the masthead", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([]);
    renderFeed();
    const mine = await screen.findByRole("link", { name: "我的此刻" });
    expect(mine).toHaveAttribute("href", "/me/moments");
  });

  it("sends a guest who tries to publish to login with returnTo=/moments", async () => {
    mocked.list.mockResolvedValue([]);
    renderFeed();
    const link = await screen.findByRole("link", { name: "发布此刻" });
    expect(link).toHaveAttribute("href", "/login?returnTo=%2Fmoments");
  });

  it("rejects blank create without calling the API", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([]);
    renderFeed();
    fireEvent.click(await screen.findByRole("button", { name: "发布此刻" }));
    expect(mocked.create).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("请填写此刻正文");
  });

  it("prevents duplicate POST while pending", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([]);
    mocked.create.mockReturnValue(new Promise(() => {}));
    renderFeed();
    fireEvent.change(await screen.findByLabelText("此刻正文"), { target: { value: "新此刻" } });
    fireEvent.click(screen.getByRole("button", { name: "发布此刻" }));
    fireEvent.click(screen.getByRole("button", { name: "发布此刻" }));
    await waitFor(() => expect(mocked.create).toHaveBeenCalledTimes(1));
  });

  /*
   * 分栏阅读（2026-12-08）：点击 feed 里的正文不再跳 /moments/:id，而是把
   * 这条此刻选进右栏（getById 拉全文，面板里渲染互动 + 评论），路由不动。
   */
  it("opens a clicked moment in the side panel instead of navigating", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([COUNTED]);
    mocked.getById.mockResolvedValue({ ...VIEW, likeCount: 5, commentCount: 2, liked: false });
    renderFeed();
    const body = await screen.findByRole("link", { name: "今晚看见流星" });
    fireEvent.click(body);

    await waitFor(() => expect(mocked.getById).toHaveBeenCalledWith("m-1"));
    expect(await screen.findByTestId("comments-m-1")).toBeInTheDocument();
    expect(screen.getByTestId("interactions-m-1")).toBeInTheDocument();
    // 没有跳页。
    expect(screen.queryByTestId("detail-page")).not.toBeInTheDocument();
  });

  it("shows a placeholder panel instead of auto-selecting on a narrow screen", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([COUNTED]);
    /* 宽屏会默认选中第一条（右栏直接给全文）；窄屏没有右栏，必须停在占位提示。 */
    const media = vi
      .spyOn(window, "matchMedia")
      .mockImplementation((query: string) => ({ matches: false, media: query }) as MediaQueryList);
    renderFeed();
    await screen.findByRole("button", { name: "5 次点赞" });
    expect(mocked.getById).not.toHaveBeenCalled();
    expect(screen.getByText(/从左侧选择一条此刻/)).toBeInTheDocument();
    media.mockRestore();
  });

  it("links the author to their profile when the username is known", async () => {
    mocked.list.mockResolvedValue([{ ...COUNTED, authorUsername: "meteor" }]);
    renderFeed();
    const author = await screen.findByRole("link", { name: "meteor" });
    expect(author).toHaveAttribute("href", "/u/meteor");
    expect(screen.queryByText("user-a")).not.toBeInTheDocument();
  });

  it("selects the new moment in the side panel after a successful create", async () => {
    signedInAuth();
    mocked.list.mockResolvedValue([]);
    mocked.create.mockResolvedValue(VIEW);
    mocked.getById.mockResolvedValue(VIEW);
    renderFeed();
    fireEvent.change(await screen.findByLabelText("此刻正文"), {
      target: { value: "今晚看见流星" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发布此刻" }));
    expect(mocked.create).toHaveBeenCalledWith({ body: "今晚看见流星" });
    // 右栏展开新此刻，feed 静默刷新（list 第二次调用）。
    await waitFor(() => expect(mocked.getById).toHaveBeenCalledWith("m-1"));
    expect(await screen.findByTestId("comments-m-1")).toBeInTheDocument();
    await waitFor(() => expect(mocked.list).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("detail-page")).not.toBeInTheDocument();
  });
});
