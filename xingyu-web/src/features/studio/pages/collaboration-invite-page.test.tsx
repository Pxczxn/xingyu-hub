import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { articlesApi } from "@/api/articles/articles.api";
import { ApiError } from "@/api/client";
import { collaborationApi } from "@/api/collaboration/collaboration.api";
import type { CollaborationInvite } from "@/api/collaboration/collaboration.types";
import { seriesApi } from "@/api/series/series.api";
import { CollaborationInvitePage } from "./CollaborationInvitePage";

/*
 * /studio/collaboration — 新建邀请 + 三块清单。
 *
 * 2026-12 改版后这页是「三个清单卡 + 新建弹窗」，不再是内联表单：表单里的
 * 「文章/星册」「目标」「有效期」「备注」都只在弹窗打开后才存在，提交按钮在
 * 「我拥有的文章/星册」回来之前是 disabled。用例因此统一先走 `openCreate()`。
 *
 * 仍然要钉住的不变量：
 *   1. 权限边界出现在「创建之前」和「拿到链接那一刻」两处；
 *   2. 展示/复制的 URL 是绝对地址（后端返回的是相对路径）；
 *   3. 复制失败必须说出来，不能假装成功；
 *   4. 不出现「已加入协作」「协作空间」，也不链到不存在的协作者页或 /works。
 */

vi.mock("@/api/articles/articles.api", () => ({ articlesApi: { listMine: vi.fn() } }));
vi.mock("@/api/series/series.api", () => ({ seriesApi: { listMine: vi.fn() } }));

vi.mock("@/api/collaboration/collaboration.api", () => ({
  collaborationApi: {
    createInvite: vi.fn(),
    resolveInvite: vi.fn(),
    acceptInvite: vi.fn(),
    listActiveInvites: vi.fn(),
    resetInviteById: vi.fn(),
    revokeInvite: vi.fn(),
    listEditors: vi.fn(),
    removeEditor: vi.fn(),
    listHosts: vi.fn(),
    leaveHost: vi.fn(),
  },
}));

const mockedApi = vi.mocked(collaborationApi);
const mockedArticles = vi.mocked(articlesApi);
const mockedSeries = vi.mocked(seriesApi);

function invite(overrides: Partial<CollaborationInvite> = {}): CollaborationInvite {
  return {
    id: "inv1",
    token: "tok-abc",
    inviteUrl: "/studio/collaboration/accept?token=tok-abc",
    targetType: "ARTICLE",
    targetId: "art-1",
    targetTitle: "我的文章",
    note: null,
    expiresAt: "2026-10-05T10:00:00Z",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/studio/collaboration"]}>
      <Routes>
        <Route path="/studio/collaboration" element={<CollaborationInvitePage />} />
        <Route path="/studio" element={<p>星坊</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

/**
 * 打开新建弹窗并等到提交按钮可用。
 *
 * 弹窗打开后会异步取「我拥有的文章/星册」，列表没回来之前提交按钮是
 * disabled —— 不等就点，点击会被静默吞掉，报错还会指向别处。
 */
async function openCreate() {
  fireEvent.click(screen.getByRole("button", { name: /新建协作邀请/ }));
  await waitFor(() => expect(screen.getByTestId("collaboration-create")).toBeEnabled());
}

/**
 * `createInvite` 还留着「只传备注字符串」的旧签名，所以参数是联合类型。
 * 这里只取当前页面真正使用的对象形态。
 */
function lastPayload() {
  const [arg] = mockedApi.createInvite.mock.calls.at(-1) ?? [];
  return typeof arg === "string" ? null : arg;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.listActiveInvites.mockResolvedValue([]);
  mockedApi.listEditors.mockResolvedValue([]);
  mockedApi.listHosts.mockResolvedValue([]);
  mockedArticles.listMine.mockResolvedValue([
    { id: "art-1", title: "我的文章", collaborationRole: "OWNER" },
  ] as Awaited<ReturnType<typeof articlesApi.listMine>>);
  mockedSeries.listMine.mockResolvedValue([
    { id: "ser-1", title: "我的星册", collaborationRole: "OWNER" },
  ] as Awaited<ReturnType<typeof seriesApi.listMine>>);
});

describe("collaboration invite page", () => {
  it("shows the capability boundary and the three empty states", async () => {
    renderPage();

    expect(screen.getByTestId("collaboration-boundary")).toHaveTextContent(
      "编辑对方的文章草稿",
    );
    expect(await screen.findByText("暂无进行中的邀请")).toBeInTheDocument();
    expect(screen.getByText("暂无协作者")).toBeInTheDocument();
    expect(screen.getByText("暂未参与他人作品")).toBeInTheDocument();
  });

  it("creates an invite and shows an ABSOLUTE url", async () => {
    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));

    const link = await screen.findByTestId("collaboration-link");
    // window.location.origin 会被拼上：裸相对路径不是可分享的链接。
    expect(link.textContent).toContain("/studio/collaboration/accept?token=tok-abc");
    expect(link.textContent).toMatch(/^https?:\/\//);
    expect(mockedApi.createInvite).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: "ARTICLE", targetId: "art-1", expiresInDays: 7 }),
    );
  });

  it("sends a trimmed note", async () => {
    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.change(screen.getByTestId("collaboration-note"), {
      target: { value: "  一起写吧  " },
    });
    fireEvent.click(screen.getByTestId("collaboration-create"));

    await waitFor(() => expect(mockedApi.createInvite).toHaveBeenCalled());
    expect(lastPayload()?.note).toBe("一起写吧");
  });

  it("omits the note entirely when it is only whitespace", async () => {
    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.change(screen.getByTestId("collaboration-note"), { target: { value: "   " } });
    fireEvent.click(screen.getByTestId("collaboration-create"));

    await waitFor(() => expect(mockedApi.createInvite).toHaveBeenCalled());
    expect(lastPayload()?.note).toBeUndefined();
  });

  it("restates the boundary next to the generated link", async () => {
    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));
    await screen.findByTestId("collaboration-link");

    expect(screen.getByTestId("collaboration-boundary-result")).toHaveTextContent(
      "编辑对方的文章草稿",
    );
  });

  it("copies the absolute url to the clipboard", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));
    await screen.findByTestId("collaboration-link");
    fireEvent.click(screen.getByTestId("collaboration-copy"));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toMatch(/^https?:\/\//);
    await waitFor(() =>
      expect(screen.getByTestId("collaboration-copy")).toHaveTextContent("已复制"),
    );

    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  });

  it("surfaces a clipboard failure instead of pretending it worked", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error("denied");
        }),
      },
    });

    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));
    await screen.findByTestId("collaboration-link");
    fireEvent.click(screen.getByTestId("collaboration-copy"));

    expect(await screen.findByTestId("collaboration-copy-error")).toHaveTextContent("复制失败");
    expect(screen.getByTestId("collaboration-copy")).toHaveTextContent("复制链接");

    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  });

  it("reports a creation failure rather than showing a bogus link", async () => {
    mockedApi.createInvite.mockRejectedValue(new Error("boom"));
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));

    expect(await screen.findByRole("alert")).toHaveTextContent("创建协作邀请失败");
    expect(screen.queryByTestId("collaboration-link")).not.toBeInTheDocument();
  });

  it("prefers the server's own explanation when it has one", async () => {
    // 页面按 `instanceof ApiError` 分支，所以必须是真实的 ApiError 实例。
    mockedApi.createInvite.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "请求被拒绝",
        status: 409,
        detail: "该作品已有进行中的邀请",
        code: "CONFLICT",
      }),
    );
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));

    expect(await screen.findByRole("alert")).toHaveTextContent("该作品已有进行中的邀请");
  });

  it("lets the user start over", async () => {
    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));
    await screen.findByTestId("collaboration-link");
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));

    await waitFor(() => expect(screen.queryByTestId("collaboration-link")).not.toBeInTheDocument());

    // 再打开是一次全新的邀请：表单，不是上一份结果。
    await openCreate();
    expect(screen.queryByTestId("collaboration-link")).not.toBeInTheDocument();
  });

  it("cannot create anything when the user owns no article", async () => {
    mockedArticles.listMine.mockResolvedValue([]);
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /新建协作邀请/ }));

    expect(await screen.findByText("暂无可选文章")).toBeInTheDocument();
    expect(screen.getByTestId("collaboration-create")).toBeDisabled();
  });

  it("does not link to a collaborator list or Legacy's dead works url", async () => {
    renderPage();
    await screen.findByText("暂无进行中的邀请");

    for (const link of screen.getAllByRole("link")) {
      const href = link.getAttribute("href") ?? "";
      // 后端没有「协作者列表」页，V2 也没有 /u/:username/works 路由。
      expect(href).not.toContain("/works");
      expect(href).not.toMatch(/collaborator/);
    }
  });

  it("never claims the invite grants collaboration", async () => {
    mockedApi.createInvite.mockResolvedValue(invite());
    renderPage();

    await openCreate();
    fireEvent.click(screen.getByTestId("collaboration-create"));
    await screen.findByTestId("collaboration-link");

    /*
     * 只在弹窗里断言。整页 textContent 会把相邻页签文案拼起来
     * （「邀请协作」+「空间分类」→ 恰好拼出「协作空间」），那是假阳性。
     */
    const dialog = screen.getByTestId("collaboration-result");
    expect(dialog).toHaveTextContent("邀请链接已生成");
    expect(dialog.textContent).not.toContain("已加入协作");
    expect(dialog.textContent).not.toContain("协作空间");
  });

  it("removes an editor and leaves a host", async () => {
    mockedApi.listEditors.mockResolvedValue([
      {
        id: "m1",
        userId: "u1",
        username: "editor_one",
        displayName: "编辑甲",
        role: "EDITOR",
        targetTitle: "我的文章",
        joinedAt: "2026-10-30T00:00:00Z",
      },
    ]);
    mockedApi.listHosts.mockResolvedValue([
      {
        id: "o1",
        userId: "u2",
        username: "host_one",
        displayName: "",
        role: "EDITOR",
        targetTitle: "别人的星册",
        joinedAt: "2026-10-30T00:00:00Z",
      },
    ]);
    mockedApi.removeEditor.mockResolvedValue(undefined);
    mockedApi.leaveHost.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText("编辑甲")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "移除" }));
    await waitFor(() => expect(mockedApi.removeEditor).toHaveBeenCalledWith("m1"));
    expect(screen.queryByText("编辑甲")).not.toBeInTheDocument();

    expect(screen.getByText("别人的星册")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "退出" }));
    await waitFor(() => expect(mockedApi.leaveHost).toHaveBeenCalledWith("o1"));
    expect(screen.queryByText("别人的星册")).not.toBeInTheDocument();
  });
});
