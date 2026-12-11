package top.pxczxn.xingyu.community.dto;

import java.time.Instant;

public record CollaborationInviteView(
        String id,
        String token,
        String inviteUrl,
        String targetType,
        String targetId,
        String targetTitle,
        String note,
        Instant expiresAt,
        String status) {}
