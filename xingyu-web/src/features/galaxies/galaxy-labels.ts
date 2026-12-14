import { formatRelativeTime } from "@/lib/relative-time";

/*
 * Display helpers shared by the Phase 2H galaxy pages.
 *
 * The backend exposes no label text for any of these enums, so every mapping
 * lives here (and is unit-tested) rather than being inlined per page.
 */

/** `GalaxySummary.official` drives the badge text. */
export function galaxyKindLabel(official: boolean): string {
  return official ? "官方星系" : "社区星系";
}

/**
 * `GalaxyMember.role` is a raw enum in the DTO. V075 起是 4 级模型
 * （OWNER > ADMIN > EDITOR > AUTHOR），历史数据里的 `MEMBER` 等价于 AUTHOR。
 * Unknown values fall through unchanged so an backend-added role still renders.
 */
export function galaxyMemberRoleLabel(role: string | null | undefined): string {
  const normalized = (role ?? "").trim().toUpperCase();
  if (normalized === "OWNER") return "创建者";
  if (normalized === "ADMIN") return "管理员";
  if (normalized === "EDITOR") return "编辑";
  if (normalized === "AUTHOR" || normalized === "MEMBER") return "成员";
  return normalized || "成员";
}

/** `Galaxy.status`：ACTIVE / PAUSED / FROZEN / DISSOLVED（V075）。 */
export function galaxyStatusLabel(status: string | null | undefined): string {
  const normalized = (status ?? "").trim().toUpperCase();
  if (normalized === "ACTIVE") return "运营中";
  if (normalized === "PAUSED") return "已暂停";
  if (normalized === "FROZEN") return "已冻结";
  if (normalized === "DISSOLVED") return "已解散";
  return normalized || "运营中";
}

/** `Galaxy.defaultLicense`：后端只保证默认值是 ALL_RIGHTS_RESERVED，其余原样兜底。 */
export function galaxyLicenseLabel(license: string | null | undefined): string {
  const normalized = (license ?? "").trim().toUpperCase();
  if (normalized === "ALL_RIGHTS_RESERVED") return "保留所有权利";
  if (normalized === "CC_BY") return "CC 署名";
  if (normalized === "CC_BY_SA") return "CC 署名—相同方式共享";
  if (normalized === "CC_BY_NC") return "CC 署名—非商业性使用";
  if (normalized === "CC_BY_NC_SA") return "CC 署名—非商业性使用—相同方式共享";
  if (normalized === "CC0") return "CC0 公共领域";
  return normalized || "保留所有权利";
}

/** `GalaxyTodoItem.priority` 是 P0 / P1 / P2，不是 HIGH / LOW。 */
export function galaxyTodoPriorityLabel(priority: string | null | undefined): string {
  const normalized = (priority ?? "").trim().toUpperCase();
  if (normalized === "P0") return "紧急";
  if (normalized === "P1") return "重要";
  if (normalized === "P2") return "一般";
  return normalized || "一般";
}

/** 审计动作码 → 中文。未知动作原样显示，避免「做了什么都看不见」。 */
export function galaxyAuditActionLabel(action: string | null | undefined): string {
  const normalized = (action ?? "").trim().toUpperCase();
  const labels: Record<string, string> = {
    ANNOUNCEMENT_CREATED: "发布公告",
    GALAXY_DISSOLVED: "解散星系",
    GALAXY_FROZEN: "冻结星系",
    GALAXY_UNFROZEN: "解冻星系",
    GALAXY_PAUSED: "暂停运营",
    GALAXY_RESUMED: "恢复运营",
    GALAXY_LIFECYCLE_CHANGED: "调整生命周期",
    GALAXY_MEMBER_CHANGED: "变更成员",
    GALAXY_SLUG_CHANGED: "修改别名",
    GALAXY_TODO_SYNC: "同步待办",
    MEMBER_BANNED: "拉黑成员",
    MEMBER_UNBANNED: "解除拉黑",
    MEMBER_ROLE_CHANGED: "调整成员角色",
    OWNER_TRANSFERRED: "转让星主",
    SUBMISSION_WITHDRAWN: "撤回投稿",
  };
  return labels[normalized] ?? (normalized || "未记录动作");
}

/** `GalaxyContentSubmission.status`。 */
export function galaxySubmissionStatusLabel(status: string | null | undefined): string {
  const normalized = (status ?? "").trim().toUpperCase();
  if (normalized === "PENDING") return "待审";
  if (normalized === "APPROVED") return "已通过";
  if (normalized === "REJECTED") return "已驳回";
  if (normalized === "EXPIRED") return "已过期";
  if (normalized === "WITHDRAWN") return "已撤回";
  return normalized || "待审";
}

/**
 * 审计日志 `targetType`：后端实际写入 USER / GALAXY / SUBMISSION 等窄枚举，
 * 和 `galaxyContentTypeLabel` 的对象类型不是一回事（后者含 SERIES / MOMENT）。
 */
export function galaxyAuditTargetLabel(targetType: string | null | undefined): string {
  const normalized = (targetType ?? "").trim().toUpperCase();
  if (normalized === "USER") return "成员";
  if (normalized === "GALAXY") return "星系";
  if (normalized === "SUBMISSION") return "投稿";
  if (normalized === "CONTENT") return "星系内容";
  if (normalized === "ANNOUNCEMENT") return "公告";
  return normalized || "记录";
}


/** `objectType` on galaxy content: SERIES / ARTICLE / MOMENT / USER. */
export function galaxyContentTypeLabel(objectType: string | null | undefined): string {
  const normalized = (objectType ?? "").trim().toUpperCase();
  if (normalized === "SERIES") return "星册";
  if (normalized === "ARTICLE") return "文章";
  if (normalized === "MOMENT") return "此刻";
  if (normalized === "USER") return "星友";
  return normalized || "内容";
}

/**
 * The three content filters mirror the Legacy tabs. `null` means "no filter".
 * TOPIC is deliberately absent — the backend never associates one.
 */
export type GalaxyContentFilter = "ARTICLE" | "SERIES" | "MOMENT" | null;

export const GALAXY_CONTENT_FILTERS: { value: GalaxyContentFilter; label: string }[] = [
  { value: null, label: "全部" },
  { value: "ARTICLE", label: "文章" },
  { value: "SERIES", label: "星册" },
  { value: "MOMENT", label: "此刻" },
];

export function galaxyContentFilterLabel(filter: GalaxyContentFilter): string {
  return GALAXY_CONTENT_FILTERS.find((item) => item.value === filter)?.label ?? "全部";
}

/** ISO timestamp -> relative time / YYYY/MM/DD; a malformed value is echoed rather than "Invalid Date". */
export function formatJoinedAt(value: string | null | undefined): string {
  if (!value) return "加入时间暂未提供";
  return formatRelativeTime(value) ?? value;
}
