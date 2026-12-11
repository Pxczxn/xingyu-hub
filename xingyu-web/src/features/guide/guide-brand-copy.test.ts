import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { guideHref } from "./guide-catalog";

const sql = [
  readFileSync(resolve(__dirname, "../../../../sql/V064__guide_brand_language.sql"), "utf8"),
  readFileSync(resolve(__dirname, "../../../../sql/V065__guide_emphasis.sql"), "utf8"),
].join("\n");

describe("brand language in 星语指南", () => {
  it("sends community-rules to the canonical rules route", () => {
    expect(guideHref("community-rules")).toBe("/rules");
    expect(guideHref("getting-started")).toBe("/guide/getting-started");
    expect(guideHref("creating")).toBe("/guide/creating");
  });

  it("keeps ratified copy and omits implementation handoff", () => {
    const bodies = [...sql.matchAll(/`body` = '((?:\\'|[^'])*)'/g)].map((match) => match[1]);
    const published = bodies.join("\n");
    expect(published).toContain("让每一颗星，都有被看见的机会");
    expect(published).toContain("欢迎来到星语");
    expect(published).toContain("在这里，遇见好内容，和同频的人。");
    expect(published).toContain("每一段创作，都有一个开始。");
    expect(published).toContain("作品已发布");
    expect(sql).toContain("**星友**");
    expect(sql).toContain("**作品已发布**");
    expect(sql).toContain("**微光、初明、星辉、长明**");
    expect(published).not.toContain("Agent");
    expect(published).not.toContain("实施分层");
    expect(published).not.toContain("给 AI");
  });
});
