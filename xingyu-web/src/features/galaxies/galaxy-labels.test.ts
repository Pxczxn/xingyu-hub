import { describe, expect, it } from "vitest";
import {
  GALAXY_CONTENT_FILTERS,
  formatJoinedAt,
  galaxyAuditActionLabel,
  galaxyAuditTargetLabel,
  galaxyContentTypeLabel,
  galaxyKindLabel,
  galaxyLicenseLabel,
  galaxyMemberRoleLabel,
  galaxyStatusLabel,
  galaxySubmissionStatusLabel,
  galaxyTodoPriorityLabel,
} from "./galaxy-labels";

describe("galaxyKindLabel", () => {
  it("maps official to 官方星系 and everything else to 社区星系", () => {
    expect(galaxyKindLabel(true)).toBe("官方星系");
    expect(galaxyKindLabel(false)).toBe("社区星系");
  });
});

describe("galaxyMemberRoleLabel", () => {
  it("translates the known enum values", () => {
    expect(galaxyMemberRoleLabel("OWNER")).toBe("创建者");
    expect(galaxyMemberRoleLabel("ADMIN")).toBe("管理员");
    expect(galaxyMemberRoleLabel("MEMBER")).toBe("成员");
  });

  it("covers the 4-level roles added by V075", () => {
    expect(galaxyMemberRoleLabel("EDITOR")).toBe("编辑");
    expect(galaxyMemberRoleLabel("AUTHOR")).toBe("成员");
  });

  it("is case-insensitive", () => {
    expect(galaxyMemberRoleLabel("owner")).toBe("创建者");
  });

  it("passes an unknown role through instead of hiding it", () => {
    expect(galaxyMemberRoleLabel("SUPERVISOR")).toBe("SUPERVISOR");
  });

  it("falls back to 成员 for null / empty input", () => {
    expect(galaxyMemberRoleLabel(null)).toBe("成员");
    expect(galaxyMemberRoleLabel("  ")).toBe("成员");
  });
});

describe("galaxyStatusLabel", () => {
  it("translates the lifecycle enum", () => {
    expect(galaxyStatusLabel("ACTIVE")).toBe("运营中");
    expect(galaxyStatusLabel("PAUSED")).toBe("已暂停");
    expect(galaxyStatusLabel("FROZEN")).toBe("已冻结");
    expect(galaxyStatusLabel("DISSOLVED")).toBe("已解散");
  });

  it("treats a missing status as ACTIVE, which is the column default", () => {
    expect(galaxyStatusLabel(null)).toBe("运营中");
  });
});

describe("galaxyLicenseLabel", () => {
  it("translates the default license and the CC family", () => {
    expect(galaxyLicenseLabel("ALL_RIGHTS_RESERVED")).toBe("保留所有权利");
    expect(galaxyLicenseLabel("CC_BY_NC_SA")).toBe("CC 署名—非商业性使用—相同方式共享");
  });

  it("echoes an unknown license rather than claiming one", () => {
    expect(galaxyLicenseLabel("CUSTOM_EULA")).toBe("CUSTOM_EULA");
    expect(galaxyLicenseLabel(null)).toBe("保留所有权利");
  });
});

describe("galaxyTodoPriorityLabel", () => {
  it("translates P0/P1/P2", () => {
    expect(galaxyTodoPriorityLabel("P0")).toBe("紧急");
    expect(galaxyTodoPriorityLabel("P1")).toBe("重要");
    expect(galaxyTodoPriorityLabel("P2")).toBe("一般");
  });

  it("falls back to 一般 for a missing value", () => {
    expect(galaxyTodoPriorityLabel(null)).toBe("一般");
  });
});

describe("galaxyAuditActionLabel", () => {
  it("translates the actions the galaxy services actually record", () => {
    expect(galaxyAuditActionLabel("GALAXY_PAUSED")).toBe("暂停运营");
    expect(galaxyAuditActionLabel("MEMBER_ROLE_CHANGED")).toBe("调整成员角色");
    expect(galaxyAuditActionLabel("OWNER_TRANSFERRED")).toBe("转让星主");
  });

  it("passes an unknown action through so the log stays honest", () => {
    expect(galaxyAuditActionLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
    expect(galaxyAuditActionLabel(null)).toBe("未记录动作");
  });
});

describe("galaxyAuditTargetLabel", () => {
  it("translates audit target types, which are narrower than content object types", () => {
    expect(galaxyAuditTargetLabel("USER")).toBe("成员");
    expect(galaxyAuditTargetLabel("GALAXY")).toBe("星系");
    expect(galaxyAuditTargetLabel("SUBMISSION")).toBe("投稿");
  });

  it("falls back to 记录 for a missing type", () => {
    expect(galaxyAuditTargetLabel(null)).toBe("记录");
  });
});

describe("galaxySubmissionStatusLabel", () => {
  it("translates the review states", () => {
    expect(galaxySubmissionStatusLabel("PENDING")).toBe("待审");
    expect(galaxySubmissionStatusLabel("APPROVED")).toBe("已通过");
    expect(galaxySubmissionStatusLabel("REJECTED")).toBe("已驳回");
    expect(galaxySubmissionStatusLabel("EXPIRED")).toBe("已过期");
    expect(galaxySubmissionStatusLabel("WITHDRAWN")).toBe("已撤回");
  });
});

describe("galaxyContentTypeLabel", () => {
  it("translates the object types the backend emits", () => {
    expect(galaxyContentTypeLabel("ARTICLE")).toBe("文章");
    expect(galaxyContentTypeLabel("SERIES")).toBe("星册");
    expect(galaxyContentTypeLabel("MOMENT")).toBe("此刻");
    expect(galaxyContentTypeLabel("USER")).toBe("星友");
  });

  it("falls back to 内容 for a missing type", () => {
    expect(galaxyContentTypeLabel(null)).toBe("内容");
  });
});

describe("formatJoinedAt", () => {
  it("formats an ISO timestamp as a zh-CN date", () => {
    expect(formatJoinedAt("2026-09-27T10:00:00Z")).toMatch(/2026/);
  });

  it("explains a missing timestamp instead of printing an empty string", () => {
    expect(formatJoinedAt(null)).toBe("加入时间暂未提供");
    expect(formatJoinedAt(undefined)).toBe("加入时间暂未提供");
  });

  it("echoes a malformed value rather than printing Invalid Date", () => {
    expect(formatJoinedAt("not-a-date")).toBe("not-a-date");
  });
});

describe("GALAXY_CONTENT_FILTERS", () => {
  it("exposes the four filters the feed renders, starting unfiltered", () => {
    expect(GALAXY_CONTENT_FILTERS.map((item) => item.label)).toEqual([
      "全部",
      "文章",
      "星册",
      "此刻",
    ]);
    expect(GALAXY_CONTENT_FILTERS[0].value).toBeNull();
  });
});
