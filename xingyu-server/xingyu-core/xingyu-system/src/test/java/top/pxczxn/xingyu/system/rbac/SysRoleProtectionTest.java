package top.pxczxn.xingyu.system.rbac;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SysRoleProtectionTest {

    @Test
    void adminRoleIsBuiltInRegardlessOfCase() {
        assertTrue(SysRoleProtection.isBuiltIn("admin"));
        assertTrue(SysRoleProtection.isBuiltIn(" ADMIN "));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"user", "member", "creator", "   "})
    void otherCodesAreNotBuiltIn(String code) {
        assertFalse(SysRoleProtection.isBuiltIn(code));
    }
}
