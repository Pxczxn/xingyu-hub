package top.pxczxn.xingyu.community.identity;

import top.pxczxn.xingyu.community.entity.CommunityUser;

import java.time.Duration;
import java.time.Instant;

/**
 * 停用宽限：24 小时内可登录并在设置取消；再 12 小时只能在登录页取消；之后只能申请。
 */
public final class DeactivationGrace {

    public static final Duration SETTINGS_CANCEL_WINDOW = Duration.ofHours(24);
    public static final Duration LOGIN_CANCEL_WINDOW = Duration.ofHours(36);

    private DeactivationGrace() {
    }

    public static DeactivationPhase phase(CommunityUser user, Instant now) {
        if (user == null) {
            return DeactivationPhase.NONE;
        }
        return phase(user.getStatus(), user.getDeactivatedAt(), now);
    }

    public static DeactivationPhase phase(String status, Instant deactivatedAt, Instant now) {
        if (!CommunityAccountStatusRules.SUSPENDED.equals(status)) {
            return DeactivationPhase.NONE;
        }
        if (deactivatedAt == null || now == null) {
            return DeactivationPhase.APPLY_ONLY;
        }
        if (now.isBefore(deactivatedAt.plus(SETTINGS_CANCEL_WINDOW))) {
            return DeactivationPhase.SETTINGS_CANCEL;
        }
        if (now.isBefore(deactivatedAt.plus(LOGIN_CANCEL_WINDOW))) {
            return DeactivationPhase.LOGIN_CANCEL;
        }
        return DeactivationPhase.APPLY_ONLY;
    }

    public static boolean allowsCommunitySession(DeactivationPhase phase) {
        return phase == DeactivationPhase.NONE || phase == DeactivationPhase.SETTINGS_CANCEL;
    }

    public static boolean allowsSelfCancel(DeactivationPhase phase) {
        return phase == DeactivationPhase.SETTINGS_CANCEL || phase == DeactivationPhase.LOGIN_CANCEL;
    }
}
