import { describe, expect, it } from "vitest";
import {
  MAX_PINNED_TOPICS,
  parsePinnedTopics,
  readLocalPinnedTopics,
  writeLocalPinnedTopics,
} from "./pinned-topics";

/*
 * 固定专题的「值」很小，但边界不少：服务端可能存进任意 JSON（这个字段是
 * 客户端偏好 blob，后端不做校验），localStorage 可能被用户/隐私模式写坏。
 * 这里只测一件事：无论读到什么，都收敛成一个干净、有上限的 `string[]`。
 */

describe("parsePinnedTopics", () => {
  it("distinguishes a missing key from an empty list", () => {
    // 这个区别决定了「新账号要不要把本机那份推上去」。
    expect(parsePinnedTopics(undefined)).toBeNull();
    expect(parsePinnedTopics(null)).toBeNull();
    expect(parsePinnedTopics([])).toEqual([]);
  });

  it("drops non-string entries, blanks and duplicates", () => {
    expect(parsePinnedTopics(["城市散步", 42, "", "   ", "城市散步", null])).toEqual(["城市散步"]);
  });

  it("trims and keeps order", () => {
    expect(parsePinnedTopics([" 厨房 ", "技术"])).toEqual(["厨房", "技术"]);
  });

  it("caps the list so a hand-edited blob cannot grow unbounded", () => {
    const many = Array.from({ length: 40 }, (_, index) => `专题${index}`);
    expect(parsePinnedTopics(many)).toHaveLength(MAX_PINNED_TOPICS);
  });

  it("rejects a value that is not an array at all", () => {
    expect(parsePinnedTopics("城市散步")).toBeNull();
    expect(parsePinnedTopics({ 0: "城市散步" })).toBeNull();
  });
});

describe("local storage round-trip", () => {
  it("writes and reads back, and removes the key when cleared", () => {
    writeLocalPinnedTopics(["厨房", "技术"]);
    expect(readLocalPinnedTopics()).toEqual(["厨房", "技术"]);

    writeLocalPinnedTopics([]);
    expect(readLocalPinnedTopics()).toEqual([]);
  });

  it("treats corrupted storage as no preference", () => {
    window.localStorage.setItem("xingyu.creators.pinnedTopics", "{not json");
    expect(readLocalPinnedTopics()).toEqual([]);
  });
});
