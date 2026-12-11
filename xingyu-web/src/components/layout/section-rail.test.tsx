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
    expect(rail.className).toContain("top-[calc(var(--shell-header-height)+2rem)]");
    expect(rail.className).not.toContain("+1rem)]");
    expect(rail.className).not.toContain("overflow-y-auto");
    expect(rail.innerHTML).not.toContain("overflow-y-auto");
  });
});
