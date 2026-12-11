package top.pxczxn.xingyu.community.dto;

import java.time.Instant;

public record CollaborationParticipantView(
        String id,
        String userId,
        String username,
        String displayName,
        String role,
        String targetType,
        String targetId,
        String targetTitle,
        String note,
        Instant joinedAt) {}
