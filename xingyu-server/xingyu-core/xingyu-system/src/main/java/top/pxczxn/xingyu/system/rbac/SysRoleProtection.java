package top.pxczxn.xingyu.system.rbac;

import java.util.Locale;

/**
 * 内置角色保护。管理端登录资格来自 {@code community_user_role} 联到未删除的 {@code sys_role.code=admin}。
 */
public final class SysRoleProtection {

    public static final String ADMIN = "admin";

    private SysRoleProtection() {
    }

    public static boolean isBuiltIn(String roleCode) {
        if (roleCode == null || roleCode.isBlank()) {
            return false;
        }
        return ADMIN.equals(roleCode.trim().toLowerCase(Locale.ROOT));
    }
}
