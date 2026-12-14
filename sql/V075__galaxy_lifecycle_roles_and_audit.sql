-- V075: 星系生命周期、4 级角色平滑升级、拉黑、内部公告、待办投影与只追加审计日志
SET NAMES utf8mb4;

ALTER TABLE `galaxy`
  ADD COLUMN `status` varchar(16) NOT NULL DEFAULT 'ACTIVE' COMMENT '生命周期状态：ACTIVE / PAUSED / FROZEN / DISSOLVED',
  ADD COLUMN `default_license` varchar(64) NOT NULL DEFAULT 'ALL_RIGHTS_RESERVED' COMMENT '默认版权协议模板',
  ADD COLUMN `group_conversation_id` varchar(36) DEFAULT NULL COMMENT '星系内部主群会话 ID',
  ADD COLUMN `dissolved_at` timestamp NULL DEFAULT NULL COMMENT '正式解散时间（UTC）';

UPDATE `galaxy_member` SET `role` = 'AUTHOR' WHERE `role` = 'MEMBER';

ALTER TABLE `galaxy_content`
  ADD COLUMN `source_type` varchar(16) NOT NULL DEFAULT 'CURATED' COMMENT '内容来源：ORIGINAL / CURATED';

CREATE TABLE IF NOT EXISTS `galaxy_slug_redirect` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `old_slug` varchar(64) NOT NULL COMMENT '旧别名',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_galaxy_old_slug` (`old_slug`),
  KEY `idx_galaxy_slug_redirect_galaxy` (`galaxy_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系别名重定向（防抢注）';

CREATE TABLE IF NOT EXISTS `galaxy_member_ban` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `user_id` varchar(36) NOT NULL COMMENT '被拉黑用户 ID',
  `operator_id` varchar(36) NOT NULL COMMENT '操作人 ID',
  `reason` varchar(200) NOT NULL COMMENT '拉黑理由',
  `expires_at` timestamp NULL DEFAULT NULL COMMENT '到期时间（NULL 表示永久）',
  `status` varchar(16) NOT NULL DEFAULT 'ACTIVE' COMMENT 'ACTIVE / LIFTED',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  `lifted_at` timestamp NULL DEFAULT NULL COMMENT '解除时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_galaxy_ban_user` (`galaxy_id`, `user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系拉黑记录';

CREATE TABLE IF NOT EXISTS `galaxy_announcement` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `author_id` varchar(36) NOT NULL COMMENT '发布人 ID',
  `title` varchar(120) NOT NULL COMMENT '公告标题',
  `body` text NOT NULL COMMENT '公告正文',
  `pinned` tinyint(1) NOT NULL DEFAULT 0 COMMENT '是否置顶',
  `visibility` varchar(16) NOT NULL DEFAULT 'PUBLIC' COMMENT 'PUBLIC / INTERNAL',
  `status` varchar(16) NOT NULL DEFAULT 'PUBLISHED' COMMENT 'PUBLISHED / ARCHIVED',
  `expires_at` timestamp NULL DEFAULT NULL COMMENT '过期时间（UTC）',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_galaxy_ann_galaxy` (`galaxy_id`, `status`, `pinned`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系公告';

CREATE TABLE IF NOT EXISTS `galaxy_todo_item` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `assignee_user_id` varchar(36) NOT NULL COMMENT '待办责任人 ID',
  `todo_type` varchar(32) NOT NULL COMMENT '待办类型',
  `priority` varchar(8) NOT NULL DEFAULT 'P1' COMMENT 'P0 / P1 / P2',
  `source_id` varchar(36) NOT NULL COMMENT '来源业务对象 ID',
  `title` varchar(200) NOT NULL COMMENT '待办标题',
  `due_at` timestamp NULL DEFAULT NULL COMMENT '截止时间（UTC）',
  `status` varchar(16) NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN / DONE / EXPIRED',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_todo_source` (`assignee_user_id`, `todo_type`, `source_id`),
  KEY `idx_todo_user_open` (`assignee_user_id`, `status`, `due_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系工作台待办投影';

CREATE TABLE IF NOT EXISTS `galaxy_audit_log` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `actor_type` varchar(16) NOT NULL COMMENT 'USER / ADMIN / SYSTEM',
  `actor_id` varchar(64) NOT NULL COMMENT '操作者 ID',
  `action` varchar(64) NOT NULL COMMENT '动作标识',
  `target_type` varchar(32) NOT NULL COMMENT '目标类型',
  `target_id` varchar(64) NOT NULL COMMENT '目标 ID',
  `before_json` text DEFAULT NULL COMMENT '变更前快照',
  `after_json` text DEFAULT NULL COMMENT '变更后快照',
  `reason` varchar(300) DEFAULT NULL COMMENT '操作理由',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_audit_galaxy_time` (`galaxy_id`, `created_at` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系只追加操作审计日志';
