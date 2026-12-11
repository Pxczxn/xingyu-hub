package top.pxczxn.xingyu.community.dto;

import lombok.Builder;
import lombok.Value;

import java.time.Instant;

@Value
@Builder
public class MeView {
    String email;
    boolean emailVerified;
    boolean mustChangePassword;
    /** {@code SETTINGS_CANCEL} / {@code LOGIN_CANCEL} / {@code APPLY_ONLY}；未停用为 null。 */
    String deactivationPhase;
    /** 管理员停用已发验证码、账号仍为 ACTIVE。 */
    boolean deactivationCodePending;
    Instant deactivationCooldownUntil;
    int deactivationAbandonCount;
}
