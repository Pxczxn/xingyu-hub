import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  formatFullDate,
  formatMonthDay,
  formatRelativeTime,
} from "./relative-time";

/*
 * Feed timestamps. `now` is always injected so these never depend on the wall
 * clock — a test that calls Date.now() starts failing the moment a boundary
 * drifts under it.
 */

const NOW = Date.parse("2026-09-29T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("formatRelativeTime", () => {
  it("returns null for missing or unparseable values", () => {
    expect(formatRelativeTime(undefined, NOW)).toBeNull();
    expect(formatRelativeTime(null, NOW)).toBeNull();
    expect(formatRelativeTime("", NOW)).toBeNull();
    expect(formatRelativeTime("not-a-date", NOW)).toBeNull();
  });

  it("formats seconds under a minute", () => {
    expect(formatRelativeTime(ago(0), NOW)).toBe("1 秒前");
    expect(formatRelativeTime(ago(15_000), NOW)).toBe("15 秒前");
    expect(formatRelativeTime(ago(MINUTE - 1), NOW)).toBe("59 秒前");
  });

  it("counts minutes, hours and days within 7 days", () => {
    expect(formatRelativeTime(ago(5 * MINUTE), NOW)).toBe("5 分钟前");
    expect(formatRelativeTime(ago(59 * MINUTE), NOW)).toBe("59 分钟前");
    expect(formatRelativeTime(ago(3 * HOUR), NOW)).toBe("3 小时前");
    expect(formatRelativeTime(ago(2 * DAY), NOW)).toBe("2 天前");
    expect(formatRelativeTime(ago(6 * DAY), NOW)).toBe("6 天前");
  });

  it("falls back to a full date once the value is 7 days or older", () => {
    expect(formatRelativeTime(ago(7 * DAY), NOW)).toBe("2026/09/22");
    expect(formatRelativeTime(ago(60 * DAY), NOW)).toBe("2026/07/31");
  });

  it("never prints a negative age when the server clock runs ahead", () => {
    expect(formatRelativeTime(new Date(NOW + 5_000).toISOString(), NOW)).toBe("1 秒前");
  });
});

describe("formatMonthDay", () => {
  it("formats MM/DD in CST", () => {
    expect(formatMonthDay("2026-12-01T03:00:00Z")).toBe("12/01");
  });

  it("returns null for a missing or unparseable value", () => {
    expect(formatMonthDay(undefined)).toBeNull();
    expect(formatMonthDay("nope")).toBeNull();
  });
});

describe("formatFullDate", () => {
  it("formats YYYY/MM/DD in CST", () => {
    expect(formatFullDate("2026-12-01T03:00:00Z")).toBe("2026/12/01");
  });

  it("returns null for a missing value", () => {
    expect(formatFullDate(null)).toBeNull();
  });
});

describe("formatDateTime", () => {
  /*
   * The `title` beside a relative age. Minute precision, never seconds: the
   * string this replaced was `toLocaleString("zh-CN")` on the same instant, and
   * it printed `2026/12/01 11:00:00` — the trailing `:00` carried nothing.
   */
  it("formats YYYY/MM/DD HH:mm in CST", () => {
    expect(formatDateTime("2026-12-01T03:00:00Z")).toBe("2026/12/01 11:00");
  });

  it("rounds the display to the minute rather than truncating the instant", () => {
    // 11:07:45 CST — seconds are dropped from the LABEL, not from the value.
    expect(formatDateTime("2026-12-01T03:07:45Z")).toBe("2026/12/01 11:07");
  });

  it("returns null for a missing or unparseable value", () => {
    expect(formatDateTime(undefined)).toBeNull();
    expect(formatDateTime("nope")).toBeNull();
  });
});
