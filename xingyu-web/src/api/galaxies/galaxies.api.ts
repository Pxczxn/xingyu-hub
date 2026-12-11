import { apiRequest } from "@/api/client";
import type {
  CreateGalaxyApplicationPayload,
  GalaxyContent,
  GalaxyContentSubmission,
  GalaxyCreationApplication,
  GalaxyCreationEligibility,
  GalaxyInvite,
  GalaxyInviteCandidate,
  GalaxyJoinRequest,
  GalaxyMember,
  GalaxySummary,
  UpdateGalaxyPayload,
} from "./galaxies.types";

export const galaxiesApi = {
  /* Public reads. Guest-reachable, no token required. */
  list: (): Promise<GalaxySummary[]> => apiRequest<GalaxySummary[]>("/api/v1/galaxies"),

  getBySlug: (slug: string): Promise<GalaxySummary> =>
    apiRequest<GalaxySummary>(`/api/v1/galaxies/${encodeURIComponent(slug)}`),

  listMembers: (slug: string, limit = 50): Promise<GalaxyMember[]> =>
    apiRequest<GalaxyMember[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/members?limit=${encodeURIComponent(limit)}`,
    ),

  listContent: (slug: string, limit = 20): Promise<GalaxyContent[]> =>
    apiRequest<GalaxyContent[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content?limit=${encodeURIComponent(limit)}`,
    ),

  /* Membership. All three need a session; guests get 401. */

  /**
   * The galaxies the caller has JOINED (Phase 3I: also the data behind
   * `/me/galaxies`). A bare `GalaxySummary[]` — the same shape as `list()`, so
   * the two are interchangeable downstream.
   */
  listMine: (): Promise<GalaxySummary[]> => apiRequest<GalaxySummary[]>("/api/v1/me/galaxies"),

  join: (slug: string): Promise<GalaxySummary> =>
    apiRequest<GalaxySummary>(`/api/v1/galaxies/${encodeURIComponent(slug)}/join`, {
      method: "POST",
    }),

  /**
   * 自主退出星系（Galaxy Membership Closure，2026-10-10）。
   * DELETE /galaxies/{slug}/members：成员 204；非成员/重复退出 404；
   * 非 MEMBER 角色 409；未登录 401。
   */
  leave: (slug: string): Promise<void> =>
    apiRequest<void>(`/api/v1/galaxies/${encodeURIComponent(slug)}/members`, {
      method: "DELETE",
    }),

  apply: (slug: string, message?: string): Promise<GalaxyJoinRequest> =>
    apiRequest<GalaxyJoinRequest>(`/api/v1/galaxies/${encodeURIComponent(slug)}/apply`, {
      method: "POST",
      body: message === undefined ? {} : { message },
    }),

  /*
   * 内容推荐（Galaxy Content Contribution，V054）。成员才能提交：
   * 游客 401、非成员 403、作品不可公开或已上架 409 —— 前端不复制这些判断，
   * 直接展示后端给出的原因。
   */

  /** 推荐一篇自己的作品到该星系；成功即进入 PENDING 待审核。 */
  submitContent: (
    slug: string,
    payload: { objectType: string; objectId: string; note?: string },
  ): Promise<GalaxyContentSubmission> =>
    apiRequest<GalaxyContentSubmission>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content-submissions`,
      { method: "POST", body: payload },
    ),

  /** 我在该星系的推荐记录与审核状态。 */
  listMySubmissions: (slug: string, limit = 20): Promise<GalaxyContentSubmission[]> =>
    apiRequest<GalaxyContentSubmission[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content-submissions/mine?limit=${encodeURIComponent(limit)}`,
    ),

  /* 星系自治管理（OWNER / ADMIN） */

  update: (slug: string, payload: UpdateGalaxyPayload): Promise<GalaxySummary> =>
    apiRequest<GalaxySummary>(`/api/v1/galaxies/${encodeURIComponent(slug)}`, {
      method: "PATCH",
      body: payload,
    }),

  listJoinRequests: (slug: string, limit = 50): Promise<GalaxyJoinRequest[]> =>
    apiRequest<GalaxyJoinRequest[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/join-requests?limit=${encodeURIComponent(limit)}`,
    ),

  approveJoinRequest: (slug: string, requestId: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/join-requests/${encodeURIComponent(requestId)}/approve`,
      { method: "POST" },
    ),

  rejectJoinRequest: (slug: string, requestId: string, reason?: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/join-requests/${encodeURIComponent(requestId)}/reject`,
      { method: "POST", body: reason === undefined ? {} : { reason } },
    ),

  listContentSubmissions: (slug: string, limit = 50): Promise<GalaxyContentSubmission[]> =>
    apiRequest<GalaxyContentSubmission[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content-submissions?limit=${encodeURIComponent(limit)}`,
    ),

  approveContentSubmission: (slug: string, submissionId: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content-submissions/${encodeURIComponent(submissionId)}/approve`,
      { method: "POST" },
    ),

  rejectContentSubmission: (slug: string, submissionId: string, reason: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content-submissions/${encodeURIComponent(submissionId)}/reject`,
      { method: "POST", body: { reason } },
    ),

  setContentPinned: (slug: string, contentId: string, pinned: boolean): Promise<GalaxyContent> =>
    apiRequest<GalaxyContent>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content/${encodeURIComponent(contentId)}`,
      { method: "PATCH", body: { pinned } },
    ),

  removeContent: (slug: string, contentId: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/content/${encodeURIComponent(contentId)}`,
      { method: "DELETE" },
    ),

  /* 成员治理 */

  updateMemberRole: (slug: string, userId: string, role: "ADMIN" | "MEMBER"): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}/role`,
      { method: "PATCH", body: { role } },
    ),

  removeMember: (slug: string, userId: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    ),

  transferOwner: (slug: string, userId: string): Promise<void> =>
    apiRequest<void>(`/api/v1/galaxies/${encodeURIComponent(slug)}/transfer-owner`, {
      method: "POST",
      body: { userId },
    }),

  /* 主动邀请（站内定向邀请） */

  searchInviteCandidates: (
    slug: string,
    query: string,
    limit = 10,
  ): Promise<GalaxyInviteCandidate[]> =>
    apiRequest<GalaxyInviteCandidate[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/invite-candidates?q=${encodeURIComponent(query)}&limit=${encodeURIComponent(limit)}`,
    ),

  listInvites: (slug: string, limit = 50): Promise<GalaxyInvite[]> =>
    apiRequest<GalaxyInvite[]>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/invites?limit=${encodeURIComponent(limit)}`,
    ),

  createInvite: (slug: string, payload: { username: string; note?: string }): Promise<GalaxyInvite> =>
    apiRequest<GalaxyInvite>(`/api/v1/galaxies/${encodeURIComponent(slug)}/invites`, {
      method: "POST",
      body: payload,
    }),

  revokeInvite: (slug: string, inviteId: string): Promise<void> =>
    apiRequest<void>(
      `/api/v1/galaxies/${encodeURIComponent(slug)}/invites/${encodeURIComponent(inviteId)}`,
      { method: "DELETE" },
    ),

  listMyPendingInvites: (limit = 20): Promise<GalaxyInvite[]> =>
    apiRequest<GalaxyInvite[]>(`/api/v1/me/galaxy-invites?limit=${encodeURIComponent(limit)}`),

  acceptInvite: (inviteId: string): Promise<GalaxySummary> =>
    apiRequest<GalaxySummary>(
      `/api/v1/me/galaxy-invites/${encodeURIComponent(inviteId)}/accept`,
      { method: "POST" },
    ),

  declineInvite: (inviteId: string): Promise<void> =>
    apiRequest<void>(`/api/v1/me/galaxy-invites/${encodeURIComponent(inviteId)}/decline`, {
      method: "POST",
    }),

  /* 社区建系申请 */

  getCreationEligibility: (): Promise<GalaxyCreationEligibility> =>
    apiRequest<GalaxyCreationEligibility>("/api/v1/me/galaxy-applications/eligibility"),

  listMyCreationApplications: (limit = 20): Promise<GalaxyCreationApplication[]> =>
    apiRequest<GalaxyCreationApplication[]>(
      `/api/v1/me/galaxy-applications?limit=${encodeURIComponent(limit)}`,
    ),

  submitCreationApplication: (
    payload: CreateGalaxyApplicationPayload,
  ): Promise<GalaxyCreationApplication> =>
    apiRequest<GalaxyCreationApplication>("/api/v1/me/galaxy-applications", {
      method: "POST",
      body: payload,
    }),
};
