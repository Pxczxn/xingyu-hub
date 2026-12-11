import { apiRequest } from "@/api/client";
import type {
  CollaborationAcceptResult,
  CollaborationInvite,
  CollaborationInviteResolve,
  CollaborationParticipant,
  CreateCollaborationInvitePayload,
} from "./collaboration.types";

export const collaborationApi = {
  listActiveInvites: (): Promise<CollaborationInvite[]> =>
    apiRequest<CollaborationInvite[]>("/api/v1/me/collaboration-invites", {
      persistToken: false,
    }),

  getCurrentInvite: async (): Promise<CollaborationInvite | null> => {
    const result = await apiRequest<CollaborationInvite | undefined>(
      "/api/v1/me/collaboration-invites/current",
      { persistToken: false },
    );
    return result ?? null;
  },

  resetInvite: (note?: string): Promise<CollaborationInvite> =>
    apiRequest<CollaborationInvite>("/api/v1/me/collaboration-invites/reset", {
      method: "POST",
      body: { note },
      persistToken: false,
    }),

  resetInviteById: (inviteId: string): Promise<CollaborationInvite> =>
    apiRequest<CollaborationInvite>(
      `/api/v1/me/collaboration-invites/${encodeURIComponent(inviteId)}/reset`,
      { method: "POST", persistToken: false },
    ),

  revokeInvite: (inviteId: string): Promise<void> =>
    apiRequest<void>(`/api/v1/me/collaboration-invites/${encodeURIComponent(inviteId)}`, {
      method: "DELETE",
      persistToken: false,
    }),

  createInvite: (
    payload?: CreateCollaborationInvitePayload | string,
  ): Promise<CollaborationInvite> => {
    const body = typeof payload === "string" || payload === undefined ? { note: payload } : payload;
    return apiRequest<CollaborationInvite>("/api/v1/me/collaboration-invites", {
      method: "POST",
      body,
      persistToken: false,
    });
  },

  resolveInvite: (token: string): Promise<CollaborationInviteResolve> =>
    apiRequest<CollaborationInviteResolve>(
      `/api/v1/collaboration/invites/resolve?token=${encodeURIComponent(token)}`,
      { persistToken: false },
    ),

  acceptInvite: (token: string): Promise<CollaborationAcceptResult> =>
    apiRequest<CollaborationAcceptResult>("/api/v1/collaboration/invites/accept", {
      method: "POST",
      body: { token },
      persistToken: false,
    }),

  declineInvite: (token: string): Promise<{ declined: boolean }> =>
    apiRequest<{ declined: boolean }>("/api/v1/collaboration/invites/decline", {
      method: "POST",
      body: { token },
      persistToken: false,
    }),

  listEditors: (): Promise<CollaborationParticipant[]> =>
    apiRequest<CollaborationParticipant[]>("/api/v1/me/collaboration-members"),

  removeEditor: (idOrMemberId: string): Promise<void> =>
    apiRequest<void>(`/api/v1/me/collaboration-members/${encodeURIComponent(idOrMemberId)}`, {
      method: "DELETE",
    }),

  listHosts: (): Promise<CollaborationParticipant[]> =>
    apiRequest<CollaborationParticipant[]>("/api/v1/me/collaboration-memberships"),

  leaveHost: (idOrOwnerId: string): Promise<void> =>
    apiRequest<void>(`/api/v1/me/collaboration-memberships/${encodeURIComponent(idOrOwnerId)}`, {
      method: "DELETE",
    }),
};
