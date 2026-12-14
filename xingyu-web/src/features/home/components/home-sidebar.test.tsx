import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HomeSidebar } from "./HomeSidebar";

describe("HomeSidebar", () => {
  it("does not duplicate the SectionRail sticky scroller", () => {
    const { container } = render(
      <MemoryRouter>
        <HomeSidebar
          topics={{ status: "error", items: [] }}
          creators={{ status: "empty", items: [] }}
          events={{ status: "empty", items: [] }}
          signedIn={false}
          followError={null}
          pendingUsername={null}
          onToggleFollow={() => undefined}
        />
      </MemoryRouter>,
    );

    const root = container.firstElementChild;
    /* 间距跟着全局密度走（gap-4），关键是它**不自己吸顶也不自己滚动**——
       吸顶与滚动由外层 SectionRail 负责。 */
    expect(root?.className).toContain("flex flex-col");
    expect(root?.className).not.toContain("sticky");
    expect(root?.className).not.toContain("overflow-y-auto");
  });
});
