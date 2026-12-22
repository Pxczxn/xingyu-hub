-- V076: 星系内容合集、主动邀请收录与投稿过期/冷却扩展
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `galaxy_collection` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `title` varchar(80) NOT NULL COMMENT '合集名称',
  `description` varchar(300) DEFAULT NULL COMMENT '合集简介',
  `cover_url` varchar(512) DEFAULT NULL COMMENT '合集封面',
  `visibility` varchar(16) NOT NULL DEFAULT 'PUBLIC' COMMENT 'PUBLIC / INTERNAL',
  `sort_order` int NOT NULL DEFAULT 0 COMMENT '排序权重',
  `created_by` varchar(36) NOT NULL COMMENT '创建人 ID',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_galaxy_col_galaxy` (`galaxy_id`, `sort_order`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系内容合集';

CREATE TABLE IF NOT EXISTS `galaxy_collection_item` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `collection_id` varchar(36) NOT NULL COMMENT '合集 ID',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `object_type` varchar(16) NOT NULL COMMENT 'ARTICLE / SERIES / MOMENT',
  `object_id` varchar(36) NOT NULL COMMENT '作品 ID',
  `sort_order` int NOT NULL DEFAULT 0 COMMENT '排序权重',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_galaxy_col_item` (`collection_id`, `object_type`, `object_id`),
  KEY `idx_galaxy_col_item_obj` (`object_type`, `object_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系合集条目';

CREATE TABLE IF NOT EXISTS `galaxy_content_invite` (
  `id` varchar(36) NOT NULL COMMENT '主键（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系 ID',
  `inviter_id` varchar(36) NOT NULL COMMENT '邀请人 ID',
  `author_id` varchar(36) NOT NULL COMMENT '作品原作者 ID',
  `object_type` varchar(16) NOT NULL COMMENT 'ARTICLE / SERIES',
  `object_id` varchar(36) NOT NULL COMMENT '作品 ID',
  `note` varchar(300) DEFAULT NULL COMMENT '邀请附言',
  `status` varchar(16) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING / ACCEPTED / DECLINED / EXPIRED / REVOKED',
  `expires_at` timestamp NULL DEFAULT NULL COMMENT '过期时间（UTC）',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  `resolved_at` timestamp NULL DEFAULT NULL COMMENT '处理时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_galaxy_ci_author` (`author_id`, `status`, `created_at`),
  KEY `idx_galaxy_ci_galaxy` (`galaxy_id`, `status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系主动邀请个人作品收录';

ALTER TABLE `galaxy_content_submission`
  ADD COLUMN `expires_at` timestamp NULL DEFAULT NULL COMMENT '投稿过期时间（UTC）',
  ADD COLUMN `closed_reason` varchar(200) DEFAULT NULL COMMENT '关闭原因（退群/移出等）',
  ADD KEY `idx_galaxy_sub_cooldown` (`galaxy_id`, `object_type`, `object_id`, `status`, `resolved_at`);
