-- 回滚 V063：删除取消停用验证码冷却列。
SET NAMES utf8mb4;

SET @col := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'community_user'
    AND COLUMN_NAME = 'deactivation_cooldown_until'
);
SET @sql := IF(
  @col = 1,
  'ALTER TABLE `community_user` DROP COLUMN `deactivation_cooldown_until`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'community_user'
    AND COLUMN_NAME = 'deactivation_abandon_count'
);
SET @sql := IF(
  @col = 1,
  'ALTER TABLE `community_user` DROP COLUMN `deactivation_abandon_count`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
