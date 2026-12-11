package top.pxczxn.xingyu.community.identity;

/**
 * 停用后的自助恢复窗口。时钟从 {@code community_user.deactivated_at} 起算。
 */
public enum DeactivationPhase {
    /** 未停用。 */
    NONE,
    /** 0–24 小时：可登录，在设置页取消停用。 */
    SETTINGS_CANCEL,
    /** 24–36 小时：不能登录，可在登录页取消停用。 */
    LOGIN_CANCEL,
    /** 超过 36 小时，或历史停用行没有时钟：只能申请恢复。 */
    APPLY_ONLY
}
