package top.pxczxn.xingyu.community.dto;

import lombok.Builder;

import java.time.Instant;

@Builder
public record GalaxyInviteView(
        String id,
        String galaxyId,
        String galaxySlug,
        String galaxyName,
        String inviteType,
        String token,
        Integer maxUses,
        Integer usedCount,
        String inviterUserId,
        String inviterUsername,
        String inviterDisplayName,
        String inviterAvatar,
        String inviteeUserId,
        String inviteeUsername,
        String inviteeDisplayName,
        String inviteeAvatar,
        String note,
        String status,
        Instant createdAt,
        Instant expiresAt,
        Instant resolvedAt) {
}
