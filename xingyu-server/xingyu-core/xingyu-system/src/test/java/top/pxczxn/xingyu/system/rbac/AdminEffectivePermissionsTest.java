package top.pxczxn.xingyu.system.rbac;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AdminEffectivePermissionsTest {

    @Test
    void adminUsesCatalogEvenWhenGrantedIsEmpty() {
        List<String> effective = AdminEffectivePermissions.resolve(
                List.of("admin"),
                List.of(),
                List.of("sys:menu:list", "sys:role:list"));
        assertEquals(List.of("sys:menu:list", "sys:role:list"), effective);
    }

    @Test
    void nonAdminKeepsGrantedPermissions() {
        List<String> effective = AdminEffectivePermissions.resolve(
                List.of("user"),
                List.of("sys:notice:list"),
                List.of("sys:menu:list", "sys:role:list"));
        assertEquals(List.of("sys:notice:list"), effective);
    }

    @Test
    void adminFallsBackToGrantedWhenCatalogEmpty() {
        List<String> effective = AdminEffectivePermissions.resolve(
                List.of("ADMIN"),
                List.of("sys:role:list"),
                List.of());
        assertEquals(List.of("sys:role:list"), effective);
    }
}
