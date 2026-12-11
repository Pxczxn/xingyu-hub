package top.pxczxn.xingyu.community.dto;

import lombok.Builder;

import java.time.Instant;

@Builder
public record GalaxyCreationApplicationView(
        String id,
        String applicantId,
        String applicantUsername,
        String applicantDisplayName,
        String applicantAvatar,
        String name,
        String slug,
        String description,
        String coverUrl,
        String joinMode,
        String reason,
        String status,
        String rejectReason,
        String createdGalaxyId,
        Instant createdAt,
        Instant resolvedAt) {
}
