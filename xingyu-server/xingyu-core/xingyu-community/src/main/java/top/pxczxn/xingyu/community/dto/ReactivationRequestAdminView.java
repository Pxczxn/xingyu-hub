package top.pxczxn.xingyu.community.dto;

import lombok.Builder;
import lombok.Value;

@Value
@Builder
public class ReactivationRequestAdminView {
    String id;
    String userId;
    String email;
    String username;
    String displayName;
    String userStatus;
    String requestStatus;
    String deactivatedAt;
    String createdAt;
    String resolvedAt;
}
