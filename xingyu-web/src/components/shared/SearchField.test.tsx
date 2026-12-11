import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SearchField } from "./SearchField";

/*
 * SearchField 的响应式与清除控件契约。原在 topics-responsive.test.tsx 里，
 * 2026-12-08 榜单页复用发现流后 RankList 撤销，这部分随组件迁到它自己的目录。
 */
describe("SearchField", () => {
  it("is full width on a phone and bounded on desktop", () => {
    render(<SearchField value="" onChange={() => {}} ariaLabel="搜索话题" placeholder="" />);
    const field = screen.getByRole("textbox", { name: "搜索话题" }).parentElement!;

    // Not a fixed 320px that cannot shrink next to the section title.
    expect(field.className).toContain("w-full");
    expect(field.className).toContain("sm:w-64");
    expect(field.className).not.toContain("w-80");
  });

  it("offers a clear control only when there is something to clear", () => {
    const onChange = vi.fn();
    const { unmount } = render(
      <SearchField value="" onChange={onChange} ariaLabel="搜索话题" placeholder="" />,
    );
    expect(screen.queryByRole("button", { name: "清除搜索" })).not.toBeInTheDocument();
    unmount();

    render(<SearchField value="设计" onChange={onChange} ariaLabel="搜索话题" placeholder="" />);
    fireEvent.click(screen.getByRole("button", { name: "清除搜索" }));
    expect(onChange).toHaveBeenCalledWith("");
  });
});
