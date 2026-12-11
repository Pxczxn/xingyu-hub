import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { topicsApi } from "@/api/topics/topics.api";
import type { TopicSummary } from "@/api/topics/topics.types";
import { AuthProvider } from "@/features/auth/auth.store";
import { TopicsDirectoryPage } from "./pages/TopicsDirectoryPage";

/*
 * 话题目录页（2026-12-08 P1）——/topics 的正主。钉住三件事：
 *   1. 页面身份是「话题」；
 *   2. 目录以 TopicCard 网格渲染，卡内名称链到 /topics/:slug；
 *   3. 失败可重试、空态给说明。
 */

vi.mock("@/api/topics/topics.api", () => ({ topicsApi: { getTopics: vi.fn() } }));

const topics = vi.mocked(topicsApi.getTopics);

function topic(over: Partial<TopicSummary> = {}): TopicSummary {
  return {
    id: "t1",
    slug: "radio",
    name: "收音机",
    followerCount: 3,
    contentCount: 12,
    ...over,
  };
}

function renderPage(url = "/topics") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <TopicsDirectoryPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  topics.mockResolvedValue([topic()]);
});

describe("TopicsDirectoryPage", () => {
  it("keeps the topic identity in the shared discover shell", async () => {
    renderPage();
    const heading = screen.getByRole("heading", { name: "话题", level: 1 });
    expect(heading.closest(".sr-only")).not.toBeNull();
    expect(screen.getByRole("navigation", { name: "发现" })).toBeInTheDocument();
  });

  it("renders the directory as a card grid linking into topic detail", async () => {
    topics.mockResolvedValue([
      topic({ id: "t1", slug: "radio", name: "收音机", contentCount: 12 }),
      topic({ id: "t2", slug: "design", name: "设计", contentCount: 4 }),
    ]);
    renderPage();
    expect(await screen.findByRole("link", { name: /收音机/ })).toHaveAttribute(
      "href",
      "/topics/radio",
    );
    expect(screen.getByRole("link", { name: /设计/ })).toHaveAttribute("href", "/topics/design");
    expect(screen.getByText("12 篇内容")).toBeInTheDocument();
  });

  it("shows an empty state when no topic exists", async () => {
    topics.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("还没有话题")).toBeInTheDocument();
  });

  it("offers a reload after a failed load", async () => {
    topics.mockRejectedValue(new Error("boom"));
    renderPage();
    expect(await screen.findByText("无法加载话题")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重新加载" })).toBeInTheDocument();
  });
});
