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
    expect(root?.className).toBe("flex flex-col gap-6");
    expect(root?.className).not.toContain("sticky");
    expect(root?.className).not.toContain("overflow-y-auto");
  });
});
