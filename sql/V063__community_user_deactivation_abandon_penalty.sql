-- V063：管理员取消停用验证码的冷却次数
--
-- 前 3 次取消为试错，不计冷却。
-- 第 4 次：24 小时内不能再申请停用；第 5 次一周；第 6 次一个月。
-- 第 7 次起 status=BANNED（多次无效操作），解禁须走恢复申请。
--
-- 可重复执行：列已存在时跳过。
SET NAMES utf8mb4;

SET @col := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'community_user'
    AND COLUMN_NAME = 'deactivation_abandon_count'
);
SET @sql := IF(
  @col = 0,
  'ALTER TABLE `community_user` ADD COLUMN `deactivation_abandon_count` int NOT NULL DEFAULT 0 COMMENT ''取消未确认停用验证码的次数'' AFTER `deactivated_at`',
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
    AND COLUMN_NAME = 'deactivation_cooldown_until'
);
SET @sql := IF(
  @col = 0,
  'ALTER TABLE `community_user` ADD COLUMN `deactivation_cooldown_until` timestamp NULL DEFAULT NULL COMMENT ''再次申请停用的冷却截止时间（UTC）'' AFTER `deactivation_abandon_count`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
