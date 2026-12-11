import { describe, expect, it } from "vitest";
import { adjacentGuides, guideExcerpt, guideHref, toGuideCatalog } from "./guide-catalog";

describe("guide catalog helpers", () => {
  it("sends community-rules to /rules and other slugs under /guide", () => {
    expect(guideHref("community-rules")).toBe("/rules");
    expect(guideHref("getting-started")).toBe("/guide/getting-started");
    expect(guideHref("creating")).toBe("/guide/creating");
  });

  it("takes the first prose line as the overview excerpt", () => {
    expect(guideExcerpt("## 标题\n\n**星友**从这里开始。")).toBe("星友从这里开始。");
    expect(guideExcerpt("```\ncode\n```\n\n正文一段。")).toBe("正文一段。");
    expect(guideExcerpt("")).toBeUndefined();
  });

  it("preserves list order and rules href when mapping pages", () => {
    const catalog = toGuideCatalog([
      { slug: "getting-started", title: "初识星语 · 阅读指南", body: "从感兴趣的内容开始。" },
      { slug: "community-rules", title: "社区公约", body: "请尊重他人。" },
    ]);
    expect(catalog.map((entry) => entry.href)).toEqual(["/guide/getting-started", "/rules"]);
    expect(catalog[1]?.title).toBe("社区公约");
    expect(adjacentGuides("getting-started", catalog).next?.href).toBe("/rules");
    expect(adjacentGuides("community-rules", catalog).previous?.slug).toBe("getting-started");
  });
});
