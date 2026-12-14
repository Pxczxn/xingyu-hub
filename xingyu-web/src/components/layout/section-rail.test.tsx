import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SectionRail } from "./SectionRail";

describe("SectionRail", () => {
  it("sticks at the content-shell offset without a nested scrollbar", () => {
    render(
      <SectionRail label="社区侧栏">
        <p>热门话题</p>
      </SectionRail>,
    );

    const rail = screen.getByRole("complementary", { name: "社区侧栏" });
    expect(rail.className).toContain("lg:sticky");
    expect(rail.className).toContain("top-[calc(var(--shell-header-height)+1rem)]");
    expect(rail.className).not.toContain("+2rem)]");
    /* 轨道自己就是滚动容器（max-h + overflow-y-auto）；要防的是"轨里再套一层滚动"。 */
    expect(rail.className).toContain("lg:overflow-y-auto");
    expect(rail.innerHTML).not.toContain("overflow-y-auto");
  });
});
