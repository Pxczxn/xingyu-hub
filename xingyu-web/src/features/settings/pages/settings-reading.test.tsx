import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  READER_DEFAULT_FONT_SIZE,
  READER_DEFAULT_LINE_HEIGHT,
  setReaderPreferences,
} from "@/lib/reader-preferences";
import { SettingsReadingPage } from "./SettingsReadingPage";

/*
 * /settings/reading — 字号 / 行距.
 *
 * The choice is written to the device store immediately (there is no 保存
 * button on purpose). The live preview uses the same CSS variables as the
 * article body, so it must follow every click.
 */
beforeEach(() => {
  localStorage.clear();
  setReaderPreferences({
    fontSize: READER_DEFAULT_FONT_SIZE,
    lineHeight: READER_DEFAULT_LINE_HEIGHT,
  });
});

describe("reading settings page", () => {
  it("writes the choice to the device store immediately", () => {
    render(<SettingsReadingPage />);

    expect(screen.getByText("18px · 标准")).toBeInTheDocument();
    expect(screen.queryByText(/星语里的文章默认按/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "增大字号" }));
    fireEvent.click(screen.getByRole("button", { name: "宽" }));
    expect(screen.getByText("20px · 宽")).toBeInTheDocument();

    expect(JSON.parse(localStorage.getItem("xingyu:reader-preferences") ?? "{}")).toEqual({
      fontSize: 20,
      lineHeight: 2,
    });
  });

  it("updates the live preview with the same CSS variables as the article body", () => {
    render(<SettingsReadingPage />);
    const preview = screen.getByTestId("reader-preview");

    expect(preview.getAttribute("style")).toContain("--reading-body-size: 18px");
    expect(preview.getAttribute("style")).toContain("--reader-line-height: 1.9");

    fireEvent.click(screen.getByRole("button", { name: "增大字号" }));
    fireEvent.click(screen.getByRole("button", { name: "宽" }));

    expect(preview.getAttribute("style")).toContain("--reading-body-size: 20px");
    expect(preview.getAttribute("style")).toContain("--reader-line-height: 2");
  });

  it("has no save button — every step is already saved", () => {
    render(<SettingsReadingPage />);
    expect(screen.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
  });
});
