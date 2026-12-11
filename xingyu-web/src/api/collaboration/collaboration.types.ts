export type CollaborationTargetType = "ARTICLE" | "SERIES" | "SPACE";

export type CollaborationInvite = {
  id: string;
  token: string;
  inviteUrl: string;
  targetType?: CollaborationTargetType;
  targetId?: string;
  targetTitle?: string;
  note: string | null;
  expiresAt: string;
  status?: string;
};

export type CreateCollaborationInvitePayload = {
  targetType: "ARTICLE" | "SERIES";
  targetId: string;
  expiresInDays: number;
  note?: string;
};

export type CollaborationInviteResolve = {
  valid: boolean;
  inviterUsername?: string;
  inviterDisplayName?: string | null;
  targetType?: CollaborationTargetType;
  targetId?: string;
  targetTitle?: string;
  note?: string;
  expiresAt?: string;
};

export type CollaborationParticipant = {
  id?: string;
  userId: string;
  username: string;
  displayName: string;
  role: "EDITOR";
  targetType?: CollaborationTargetType;
  targetId?: string;
  targetTitle?: string;
  note?: string;
  joinedAt: string;
};

export type CollaborationAcceptResult = {
  accepted: boolean;
  inviterUsername?: string;
  inviterDisplayName?: string | null;
  targetType?: CollaborationTargetType;
  targetId?: string;
  targetTitle?: string;
  note?: string;
};

export const INVITE_VALID_DAYS = 7;
