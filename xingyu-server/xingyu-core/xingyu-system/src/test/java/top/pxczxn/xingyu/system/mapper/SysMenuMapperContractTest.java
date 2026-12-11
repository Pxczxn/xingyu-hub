package top.pxczxn.xingyu.system.mapper;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertTrue;

class SysMenuMapperContractTest {

    @Test
    void enabledPermissionCatalogIgnoresDeletedAndBlankCodes() throws IOException {
        Path sourceFile = Path.of("src/main/java/top/pxczxn/xingyu/system/mapper/SysMenuMapper.java");
        assertTrue(Files.isRegularFile(sourceFile), sourceFile.toAbsolutePath().toString());
        String source = Files.readString(sourceFile);
        assertTrue(source.contains("selectEnabledPermissions"));
        assertTrue(source.contains("m.status = 1"));
        assertTrue(source.contains("m.deleted = 0"));
        assertTrue(source.contains("m.permission != ''"));
    }
}
