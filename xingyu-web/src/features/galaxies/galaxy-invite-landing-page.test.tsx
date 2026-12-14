import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import { useAuth } from "@/features/auth/auth.store";
import { GalaxyInviteLandingPage } from "./pages/GalaxyInviteLandingPage";

vi.mock("@/api/galaxies/galaxies.api", () => ({
  galaxiesApi: {
    previewLinkInvite: vi.fn(),
    acceptLinkInvite: vi.fn(),
  },
}));

vi.mock("@/features/auth/auth.store", () => ({
  useAuth: vi.fn(),
}));

const mockedApi = vi.mocked(galaxiesApi);
const mockedUseAuth = vi.mocked(useAuth);

function renderLanding(token = "tok-abc") {
  return render(
    <MemoryRouter initialEntries={[`/galaxy-invites/${token}`]}>
      <Routes>
        <Route path="/galaxy-invites/:token" element={<GalaxyInviteLandingPage />} />
        <Route path="/galaxies/:slug" element={<div data-testid="galaxy-detail">星系详情</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GalaxyInviteLandingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows login CTA for guest visitors", async () => {
    mockedUseAuth.mockReturnValue({ status: "unauthenticated" } as ReturnType<typeof useAuth>);
    mockedApi.previewLinkInvite.mockResolvedValue({
      inviteId: "inv-1",
      galaxyId: "g-1",
      galaxySlug: "dev",
      galaxyName: "前端星系",
      galaxyDescription: "一起写代码",
      galaxyCoverUrl: null,
      official: false,
      memberCount: 12,
      inviterName: "xchen",
      note: "欢迎加入",
      status: "PENDING",
      maxUses: 10,
      usedCount: 2,
      expiresAt: null,
      usable: true,
      alreadyMember: false,
    });

    renderLanding("tok-abc");

    expect(await screen.findByText("前端星系")).toBeInTheDocument();
    const loginLink = screen.getByRole("link", { name: "登录后加入星系" });
    expect(loginLink).toHaveAttribute("href", "/login?returnTo=%2Fgalaxy-invites%2Ftok-abc");
  });

  it("lets logged-in user accept link invite and redirects to galaxy", async () => {
    mockedUseAuth.mockReturnValue({ status: "authenticated" } as ReturnType<typeof useAuth>);
    mockedApi.previewLinkInvite.mockResolvedValue({
      inviteId: "inv-1",
      galaxyId: "g-1",
      galaxySlug: "dev",
      galaxyName: "前端星系",
      galaxyDescription: "一起写代码",
      galaxyCoverUrl: null,
      official: false,
      memberCount: 12,
      inviterName: "xchen",
      note: null,
      status: "PENDING",
      maxUses: 10,
      usedCount: 2,
      expiresAt: null,
      usable: true,
      alreadyMember: false,
    });
    mockedApi.acceptLinkInvite.mockResolvedValue({
      id: "g-1",
      slug: "dev",
      name: "前端星系",
      official: false,
      joinMode: "OPEN",
      memberCount: 13,
      joined: true,
      myRole: "MEMBER",
    });

    renderLanding("tok-abc");

    const joinBtn = await screen.findByRole("button", { name: "接受邀请并加入" });
    fireEvent.click(joinBtn);

    await waitFor(() => {
      expect(mockedApi.acceptLinkInvite).toHaveBeenCalledWith("tok-abc");
      expect(screen.getByTestId("galaxy-detail")).toBeInTheDocument();
    });
  });

  it("shows honest expired state without join button", async () => {
    mockedUseAuth.mockReturnValue({ status: "authenticated" } as ReturnType<typeof useAuth>);
    mockedApi.previewLinkInvite.mockResolvedValue({
      inviteId: "inv-1",
      galaxyId: "g-1",
      galaxySlug: "dev",
      galaxyName: "前端星系",
      galaxyDescription: null,
      galaxyCoverUrl: null,
      official: false,
      memberCount: 12,
      inviterName: "xchen",
      note: null,
      status: "EXPIRED",
      maxUses: 10,
      usedCount: 2,
      expiresAt: null,
      usable: false,
      alreadyMember: false,
    });

    renderLanding("tok-expired");

    expect(await screen.findByText("该邀请链接已过期")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "接受邀请并加入" })).not.toBeInTheDocument();
  });
});
