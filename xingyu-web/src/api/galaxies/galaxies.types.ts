/*
 * Galaxy contract (Phase 2H live probe 2026-09-27).
 *
 * Public (guest-readable):
 *   GET  /api/v1/galaxies?limit=N            -> GalaxySummary[]
 *   GET  /api/v1/galaxies/{slug}             -> GalaxySummary
 *   GET  /api/v1/galaxies/{slug}/members     -> GalaxyMember[]  (default limit 50)
 *   GET  /api/v1/galaxies/{slug}/content     -> GalaxyContent[] (default limit 20)
 *
 * Member-only (session required):
 *   GET  /api/v1/me/galaxies                 -> GalaxySummary[]  (joined only)
 *   POST /api/v1/galaxies/{slug}/join        -> GalaxySummary
 *   POST /api/v1/galaxies/{slug}/apply       -> GalaxyJoinRequest
 *
 * Notes (Galaxy Identity & Content Contract, verified 2026-10-10 Phase 4.2):
 *  - Every galaxy route is keyed by `slug`, never by id. There is no /galaxies/{id}.
 *  - `GET /galaxies` ignores `limit` and returns every galaxy. List items carry
 *    `joinMode` but NEVER `joined` (no per-row viewer queries); the detail
 *    endpoint is the only source of the viewer-scoped `joined` tri-state.
 *  - `joined`: true/false for signed-in viewers, null/absent for guests —
 *    "unknown" must never render as "not joined".
 *  - `joinMode` (OPEN/APPROVAL) drives the join control directly: OPEN joins in
 *    one call; APPROVAL goes straight to /apply. The old join→409→apply probe
 *    and the listMine full-scan are gone.
 *  - `description`/`coverUrl` come from V051 columns (null until content is
 *    written by admin); render a designed empty state, never fake copy.
 *  - `GalaxyContent` is the shared ContentSummary shape: title/summary/updatedAt
 *    come from live `search_document` rows (removed_at IS NULL — moderated
 *    content disappears from the listing automatically); `cover` is null for
 *    SERIES/MOMENT (no cover source — visual fallback required).
 */

export type GalaxySummary = {
  id: string;
  slug: string;
  name: string;
  official: boolean;
  memberCount: number;
  /** OPEN 直入 / APPROVAL 需申请（列表与详情均有）。 */
  joinMode: string;
  /** viewer-scoped；仅详情端点填充，列表恒缺省。 */
  joined?: boolean | null;
  /** V051；admin 未填写时为 null —— 空值降级，不伪造文案。 */
  description?: string | null;
  /** V051；null 时用确定性装饰图降级。 */
  coverUrl?: string | null;
  /** 已挂载可见内容数（过滤治理隐藏）；仅详情端点填充。 */
  contentCount?: number | null;
  /** 当前登录用户在该星系中的角色（OWNER / ADMIN / MEMBER）；仅详情端点填充。 */
  myRole?: string | null;
  /** 当前登录用户是否有待审入群申请；仅详情端点填充。 */
  pendingJoinRequest?: boolean | null;
};

export type GalaxyMember = {
  userId: string;
  username: string;
  displayName: string | null;
  role: string;
  joinedAt: string;
  avatar?: string | null;
};

export type GalaxyContent = {
  id: string;
  objectType: string;
  objectId: string;
  title: string;
  /** search_document.summary；admin admin 挂载响应为 null，列表必有。 */
  summary?: string | null;
  /** ARTICLE 才可能有；SERIES/MOMENT 恒 null（无封面源）。 */
  cover?: string | null;
  authorName?: string | null;
  updatedAt?: string | null;
  pinned: boolean;
};

export type GalaxyJoinRequest = {
  id: string;
  galaxyId: string;
  galaxySlug: string;
  galaxyName: string;
  message: string | null;
  status: string;
  createdAt: string;
  applicantUserId?: string | null;
  applicantUsername?: string | null;
  applicantDisplayName?: string | null;
  applicantAvatar?: string | null;
};

export type UpdateGalaxyPayload = {
  name?: string;
  description?: string | null;
  coverUrl?: string | null;
  joinMode?: "OPEN" | "APPROVAL";
};

export type GalaxyInvite = {
  id: string;
  galaxyId: string;
  galaxySlug: string | null;
  galaxyName: string | null;
  inviteType: string;
  token?: string | null;
  maxUses?: number;
  usedCount?: number;
  inviterUserId: string;
  inviterUsername: string | null;
  inviterDisplayName: string | null;
  inviterAvatar: string | null;
  inviteeUserId: string | null;
  inviteeUsername: string | null;
  inviteeDisplayName: string | null;
  inviteeAvatar: string | null;
  note: string | null;
  status: string;
  createdAt: string;
  expiresAt: string | null;
  resolvedAt: string | null;
};

export type GalaxyInviteCandidate = {
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string | null;
};

export type GalaxyCreationEligibility = {
  eligible: boolean;
  publishedArticleCount: number;
  requiredPublishedArticles: number;
  reason: string | null;
};

export type GalaxyCreationApplication = {
  id: string;
  applicantId: string;
  applicantUsername: string | null;
  applicantDisplayName: string | null;
  applicantAvatar: string | null;
  name: string;
  slug: string;
  description: string | null;
  coverUrl: string | null;
  joinMode: string;
  reason: string;
  status: string;
  rejectReason: string | null;
  createdGalaxyId: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type CreateLinkInvitePayload = {
  maxUses?: number;
  expiresInHours?: number;
  note?: string;
};

export type GalaxyLinkInvitePreview = {
  inviteId: string;
  galaxyId: string;
  galaxySlug: string;
  galaxyName: string;
  galaxyDescription: string | null;
  galaxyCoverUrl: string | null;
  official: boolean;
  memberCount: number;
  inviterName: string;
  note: string | null;
  status: string;
  token?: string | null;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  usable: boolean;
  alreadyMember: boolean;
};

export type GalaxyWorkbenchSummary = {
  galaxyId: string;
  slug: string;
  name: string;
  coverUrl: string | null;
  official: boolean;
  status: string;
  myRole: string;
  openTodoCount: number;
};

export type GalaxyTodoItem = {
  id: string;
  galaxyId: string;
  todoType: string;
  priority: string;
  sourceId: string;
  title: string;
  dueAt: string | null;
  status: string;
  createdAt: string;
};

export type GalaxyAnnouncement = {
  id: string;
  galaxyId: string;
  authorId: string;
  title: string;
  body: string;
  pinned: boolean;
  visibility: string;
  status: string;
  createdAt: string;
};

export type GalaxyCollection = {
  id: string;
  galaxyId: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  visibility: string;
  sortOrder: number;
  createdAt: string;
};

export type GalaxyAuditLog = {
  id: string;
  galaxyId: string;
  actorType: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  beforeJson: string | null;
  afterJson: string | null;
  reason: string | null;
  createdAt: string;
};

export type GalaxyMemberBan = {
  id: string;
  galaxyId: string;
  userId: string;
  operatorId: string;
  reason: string;
  expiresAt: string | null;
  status: string;
  createdAt: string;
};

export type GalaxyWorkbenchOverview = {
  galaxyId: string;
  slug: string;
  name: string;
  description: string | null;
  coverUrl: string | null;
  official: boolean;
  status: string;
  defaultLicense: string;
  myRole: string;
  capabilities: string[];
  memberCount: number;
  contentCount: number;
  pendingJoinRequests: number;
  pendingSubmissions: number;
  todos: GalaxyTodoItem[];
  announcements: GalaxyAnnouncement[];
};

export type CreateGalaxyApplicationPayload = {
  name: string;
  slug: string;
  description?: string | null;
  coverUrl?: string | null;
  joinMode?: "OPEN" | "APPROVAL";
  reason: string;
};

/**
 * 内容推荐记录（Galaxy Content Contribution，V054）。
 *
 * 契约（community 端返回裸对象/数组，不包 Result）：
 *   POST /galaxies/{slug}/content-submissions        -> GalaxyContentSubmissionView
 *   GET  /galaxies/{slug}/content-submissions/mine   -> GalaxyContentSubmissionView[]
 *
 * 语义要点：
 *  - 只有星系成员可推荐；游客 401、非成员 403、作品不可公开/已上架 409。
 *  - `title`/`summary` 取自活文档（search_document.removed_at IS NULL）：
 *    作品被下架或删除后为 null —— 按「内容不可用」降级，不能沿用旧标题。
 *  - `status`：PENDING 待审核 / APPROVED 已上架 / REJECTED 未通过；
 *    REJECTED 必带 `rejectReason`（作者要知道为什么被拒）。
 */
export type GalaxyContentSubmission = {
  id: string;
  galaxyId: string;
  galaxySlug: string;
  galaxyName: string;
  objectType: string;
  objectId: string;
  title: string | null;
  summary: string | null;
  submitterId: string;
  submitterName: string;
  note: string | null;
  status: string;
  rejectReason: string | null;
  createdAt: string;
  resolvedAt: string | null;
};
