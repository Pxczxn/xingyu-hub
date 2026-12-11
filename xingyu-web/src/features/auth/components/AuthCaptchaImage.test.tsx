import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthCaptchaImage } from "./AuthCaptchaImage";

describe("AuthCaptchaImage", () => {
  it("refreshes on click without submitting a surrounding form", async () => {
    const onRefresh = vi.fn();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());

    render(
      <form onSubmit={onSubmit}>
        <AuthCaptchaImage src="data:image/png;base64,aaa" onRefresh={onRefresh} />
        <button type="submit">提交</button>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "换一张验证码" }));

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
