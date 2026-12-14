package top.pxczxn.xingyu.community.dto;

import lombok.Builder;
import lombok.Value;

import java.time.Instant;

@Value
@Builder
public class GalaxyLinkInvitePreviewView {
    String inviteId;
    String galaxyId;
    String galaxySlug;
    String galaxyName;
    String galaxyDescription;
    String galaxyCoverUrl;
    boolean official;
    long memberCount;
    String inviterName;
    String note;
    String status;
    int maxUses;
    int usedCount;
    Instant expiresAt;
    boolean usable;
    boolean alreadyMember;
}
