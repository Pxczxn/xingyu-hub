-- 回滚 V062：删除停用时钟列与恢复申请表。
SET NAMES utf8mb4;

DROP TABLE IF EXISTS `community_account_reactivation_request`;

SET @col := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'community_user'
    AND COLUMN_NAME = 'deactivated_at'
);
SET @sql := IF(
  @col = 1,
  'ALTER TABLE `community_user` DROP COLUMN `deactivated_at`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
