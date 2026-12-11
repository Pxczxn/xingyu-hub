package top.pxczxn.xingyu.system.rbac;

import java.util.List;

/**
 * 计算管理端会话的有效权限。内置 admin 角色使用启用菜单权限全集，
 * 不因 {@code sys_role_menu} 被清空而变成空列表。
 */
public final class AdminEffectivePermissions {

    private AdminEffectivePermissions() {
    }

    public static List<String> resolve(List<String> roleCodes, List<String> granted, List<String> catalog) {
        List<String> roles = roleCodes == null ? List.of() : roleCodes;
        boolean admin = roles.stream().anyMatch(SysRoleProtection::isBuiltIn);
        if (admin && catalog != null && !catalog.isEmpty()) {
            return List.copyOf(catalog);
        }
        return granted == null ? List.of() : List.copyOf(granted);
    }
}
