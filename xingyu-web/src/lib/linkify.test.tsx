import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderLinkifiedText } from "./linkify";

/*
 * 裸 URL 自动转链接（2026-12-08）。此刻是纯文本流，发布框里贴的 URL 读出来
 * 必须可以点；尾随标点不算 URL 的一部分；没有 URL 的文本原样返回字符串。
 */
describe("renderLinkifiedText", () => {
  it("returns the original string when there is no URL", () => {
    const result = renderLinkifiedText("旧目录卡上多了一个点，希望下一任读者能看见。");
    expect(result).toBe("旧目录卡上多了一个点，希望下一任读者能看见。");
  });

  it("wraps a bare URL in an anchor that opens a new tab", () => {
    render(<p data-testid="host">{renderLinkifiedText("看看这篇 https://example.com/a?b=1 记录")}</p>);
    const link = screen.getByRole("link", { name: "https://example.com/a?b=1" });
    expect(link).toHaveAttribute("href", "https://example.com/a?b=1");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    /* 分段渲染后整体文本不丢字。 */
    expect(screen.getByTestId("host").textContent).toBe(
      "看看这篇 https://example.com/a?b=1 记录",
    );
  });

  it("does not swallow trailing punctuation or following prose into the URL", () => {
    const { getByRole } = render(
      <p data-testid="host">{renderLinkifiedText("地址是 https://example.com/x。明天见！")}</p>,
    );
    const link = getByRole("link", { name: "https://example.com/x" });
    expect(link.textContent).toBe("https://example.com/x");
    /* 句读和后文留在正文里（链接外的裸文本节点）。 */
    expect(document.querySelector("[data-testid='host']")?.textContent).toBe(
      "地址是 https://example.com/x。明天见！",
    );
  });

  it("stops click propagation so the feed row does not hijack the navigation", () => {
    let bubbled = false;
    render(
      // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
      <div
        onClick={() => {
          bubbled = true;
        }}
      >
        {renderLinkifiedText("https://example.com")}
      </div>,
    );
    screen.getByRole("link", { name: "https://example.com" }).click();
    expect(bubbled).toBe(false);
  });

  it("keeps multiple URLs and the text between them", () => {
    render(
      <p data-testid="host">
        {renderLinkifiedText("首篇 https://a.example/1 中段 https://b.example/2 尾")}
      </p>,
    );
    expect(screen.getByRole("link", { name: "https://a.example/1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://b.example/2" })).toBeInTheDocument();
    expect(screen.getByTestId("host").textContent).toBe(
      "首篇 https://a.example/1 中段 https://b.example/2 尾",
    );
  });
});
