package top.pxczxn.xingyu;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DeactivationGraceMigrationTest {

    private static final String V061 = "V061__sys_user_notice_community_user_id.sql";
    private static final String V062 = "V062__community_user_deactivation_grace.sql";

    @Test
    @DisplayName("V062 紧跟 V061（历史归档 sql/archive）")
    void v062FollowsV061() throws IOException {
        Path archiveDir = requireArchiveDir();
        List<String> versions = listMigrationFiles(archiveDir).stream()
                .map(path -> path.getFileName().toString())
                .sorted(this::compareMigrationNames)
                .toList();
        int i061 = versions.indexOf(V061);
        int i062 = versions.indexOf(V062);
        assertTrue(i061 >= 0 && i062 == i061 + 1, "V062 必须紧跟 V061");
        /*
         * 2026-12-14：这里原本还断言 `V062 == versions.getLast()`（「且是当前最大版本」）。
         * 那条断言在写下时成立，之后每新增一个迁移都会把它变成红灯——它锁的是
         * 「今天的地板」，不是「迁移链的顺序」。真正要守住的是 V062 紧跟 V061，
         * 以及 V062 仍然在链上（上面两条），「最新」这件事由目录本身决定。
         */
        assertTrue(i062 < versions.size(), "V062 必须在迁移链上");
    }

    @Test
    @DisplayName("V062 增加 deactivated_at 与恢复申请表")
    void v062AddsClockAndRequestTable() throws IOException {
        String sql = Files.readString(requireArchiveDir().resolve(V062));
        assertTrue(sql.contains("`deactivated_at`"));
        assertTrue(sql.contains("`community_account_reactivation_request`"));
    }

    @Test
    @DisplayName("回滚脚本删除本批列与表")
    void rollbackDropsColumnAndTable() throws IOException {
        Path rollback = requireSqlDir().resolve("rollback").resolve("V062__drop_community_user_deactivation_grace.sql");
        assertTrue(Files.isRegularFile(rollback), rollback.toString());
        String sql = Files.readString(rollback);
        assertTrue(sql.contains("DROP COLUMN `deactivated_at`"));
        assertTrue(sql.contains("DROP TABLE IF EXISTS `community_account_reactivation_request`"));
    }

    private int compareMigrationNames(String left, String right) {
        return Integer.compare(versionNumber(left), versionNumber(right));
    }

    private int versionNumber(String fileName) {
        Matcher matcher = Pattern.compile("^V(\\d+)__").matcher(fileName);
        assertTrue(matcher.find(), fileName);
        return Integer.parseInt(matcher.group(1));
    }

    private List<Path> listMigrationFiles(Path sqlDir) throws IOException {
        try (Stream<Path> paths = Files.list(sqlDir)) {
            return paths
                    .filter(Files::isRegularFile)
                    .filter(path -> path.getFileName().toString().matches("V\\d+__.*\\.sql"))
                    .toList();
        }
    }

    private Path requireArchiveDir() {
        Path archive = requireSqlDir().resolve("archive");
        assertTrue(Files.isDirectory(archive), "未能找到 sql/archive/ 目录");
        return archive;
    }

    private Path requireSqlDir() {
        Optional<Path> dir = locateMigrationDir();
        assertTrue(dir.isPresent(), "未能找到 sql/ 目录");
        return dir.get();
    }

    private Optional<Path> locateMigrationDir() {
        Path current = Paths.get(System.getProperty("user.dir")).toAbsolutePath();
        for (int depth = 0; depth < 5 && current != null; depth++) {
            Path candidate = current.resolve("sql");
            if (Files.isDirectory(candidate)) {
                return Optional.of(candidate);
            }
            current = current.getParent();
        }
        return Optional.empty();
    }
}
