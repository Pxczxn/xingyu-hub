package top.pxczxn.xingyu.community.galaxy.service;

import top.pxczxn.xingyu.common.contract.ContractException;
import top.pxczxn.xingyu.common.contract.ErrorCode;

import java.util.List;
import java.util.Locale;

/**
 * 星系 4 级组织角色权限工具（OWNER > ADMIN > EDITOR > AUTHOR）。
 *
 * <p>兼容历史数据中的 {@code MEMBER}（等价于 {@code AUTHOR}）。
 */
public final class GalaxyRoleSupport {

    public static final String OWNER = "OWNER";
    public static final String ADMIN = "ADMIN";
    public static final String EDITOR = "EDITOR";
    public static final String AUTHOR = "AUTHOR";

    private GalaxyRoleSupport() {}

    public static String normalize(String role) {
        if (role == null || role.isBlank()) {
            return AUTHOR;
        }
        String upper = role.trim().toUpperCase(Locale.ROOT);
        if ("MEMBER".equals(upper)) {
            return AUTHOR;
        }
        return upper;
    }

    public static int rank(String role) {
        return switch (normalize(role)) {
            case OWNER -> 4;
            case ADMIN -> 3;
            case EDITOR -> 2;
            default -> 1;
        };
    }

    public static boolean isAtLeast(String actualRole, String requiredRole) {
        return rank(actualRole) >= rank(requiredRole);
    }

    public static void requireAtLeast(String actualRole, String requiredRole, String message) {
        if (!isAtLeast(actualRole, requiredRole)) {
            throw new ContractException(ErrorCode.AUTH_FORBIDDEN, message);
        }
    }

    public static List<String> capabilitiesFor(String role) {
        String normalized = normalize(role);
        return switch (normalized) {
            case OWNER -> List.of(
                    "workbench:view",
                    "content:curate",
                    "content:announce",
                    "content:collection",
                    "member:manage",
                    "member:ban",
                    "role:manage_admin",
                    "galaxy:settings",
                    "galaxy:lifecycle",
                    "galaxy:transfer_owner",
                    "audit:view");
            case ADMIN -> List.of(
                    "workbench:view",
                    "content:curate",
                    "content:announce",
                    "content:collection",
                    "member:manage",
                    "member:ban",
                    "galaxy:settings",
                    "audit:view");
            case EDITOR -> List.of(
                    "workbench:view",
                    "content:curate",
                    "content:announce",
                    "content:collection",
                    "audit:view");
            default -> List.of("workbench:view", "content:submit");
        };
    }
}
