-- V062：停用宽限时钟 + 恢复申请
--
-- deactivated_at 记录停用生效时刻（UTC）。
-- 0–24h 可登录并在设置页取消；24–36h 限制登录但可在登录页取消；36h 后只能申请恢复。
-- 历史 SUSPENDED 且 deactivated_at 为空的行视为已过 36h（只能申请）。
--
-- 可重复执行：列或表已存在时跳过。
SET NAMES utf8mb4;

SET @col := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'community_user'
    AND COLUMN_NAME = 'deactivated_at'
);
SET @sql := IF(
  @col = 0,
  'ALTER TABLE `community_user` ADD COLUMN `deactivated_at` timestamp NULL DEFAULT NULL COMMENT ''停用生效时间（UTC）'' AFTER `status`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `community_account_reactivation_request` (
  `id` varchar(36) NOT NULL COMMENT '申请标识',
  `user_id` varchar(36) NOT NULL COMMENT '社区用户标识',
  `status` varchar(32) NOT NULL COMMENT 'PENDING/APPROVED/REJECTED',
  `created_at` timestamp NOT NULL COMMENT '申请时间（UTC）',
  `resolved_at` timestamp NULL DEFAULT NULL COMMENT '处理时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_reactivation_user_status` (`user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='账号停用后的恢复申请';
