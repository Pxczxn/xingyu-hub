package top.pxczxn.xingyu.community.dto;

import lombok.Builder;

@Builder
public record GalaxyInviteCandidateView(
        String userId,
        String username,
        String displayName,
        String avatar) {
}
