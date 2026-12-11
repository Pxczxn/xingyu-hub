package top.pxczxn.xingyu.community.identity;

import java.time.Duration;
import java.time.Instant;

/**
 * 管理员取消未确认停用验证码：前 3 次试错不计冷却；
 * 之后 24 小时 / 一周 / 一个月；再取消则以多次无效操作封禁，解禁须申请。
 */
public final class DeactivationAbandonPenalty {

    public static final int FREE_TRIES = 3;
    public static final int BAN_STRIKE = FREE_TRIES + 4;

    private DeactivationAbandonPenalty() {
    }

    public static Duration durationForStrike(int strike) {
        if (bansAccount(strike)) {
            return Duration.ZERO;
        }
        int penalty = strike - FREE_TRIES;
        if (penalty <= 0) {
            return Duration.ZERO;
        }
        if (penalty == 1) {
            return Duration.ofHours(24);
        }
        if (penalty == 2) {
            return Duration.ofDays(7);
        }
        return Duration.ofDays(30);
    }

    public static boolean bansAccount(int strike) {
        return strike >= BAN_STRIKE;
    }

    public static Instant cooldownUntil(int strike, Instant now) {
        Duration duration = durationForStrike(strike);
        if (duration.isZero()) {
            return null;
        }
        return now.plus(duration);
    }
}
