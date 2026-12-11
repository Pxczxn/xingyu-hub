package top.pxczxn.xingyu.community.dto;

/**
 * 停用申请的结果：普通账号当场停用；管理员账号先发确认邮件。
 */
public record AccountDeactivationResult(boolean pendingEmailConfirmation, boolean mailPending) {

    public static AccountDeactivationResult deactivated() {
        return new AccountDeactivationResult(false, false);
    }

    public static AccountDeactivationResult pendingEmail(boolean mailPending) {
        return new AccountDeactivationResult(true, mailPending);
    }
}
