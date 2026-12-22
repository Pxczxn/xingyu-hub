-- V074: 星系主动邀请与建系申请（Galaxy Invites & Creation Applications）
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `galaxy_invite` (
  `id` varchar(36) NOT NULL COMMENT '邀请标识（UUID）',
  `galaxy_id` varchar(36) NOT NULL COMMENT '星系标识',
  `inviter_id` varchar(36) NOT NULL COMMENT '邀请人（community_user.id）',
  `invite_type` varchar(16) NOT NULL DEFAULT 'DIRECT' COMMENT '邀请类型：DIRECT 站内定向 / LINK 站外链接（预留）',
  `invitee_user_id` varchar(36) DEFAULT NULL COMMENT '被邀请人（DIRECT 必填，LINK 为空）',
  `token` varchar(64) DEFAULT NULL COMMENT '邀请链接令牌（LINK 预留）',
  `note` varchar(300) DEFAULT NULL COMMENT '邀请附言（可选）',
  `max_uses` int NOT NULL DEFAULT 1 COMMENT '最大可用次数',
  `used_count` int NOT NULL DEFAULT 0 COMMENT '已使用次数',
  `status` varchar(16) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING / ACCEPTED / DECLINED / REVOKED / EXPIRED',
  `expires_at` timestamp NULL DEFAULT NULL COMMENT '过期时间（UTC）',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  `resolved_at` timestamp NULL DEFAULT NULL COMMENT '处理时间（UTC）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_galaxy_invite_token` (`token`),
  KEY `idx_galaxy_invite_galaxy` (`galaxy_id`, `status`, `created_at`),
  KEY `idx_galaxy_invite_invitee` (`invitee_user_id`, `status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='星系邀请记录';

CREATE TABLE IF NOT EXISTS `galaxy_creation_application` (
  `id` varchar(36) NOT NULL COMMENT '申请标识（UUID）',
  `applicant_id` varchar(36) NOT NULL COMMENT '申请人（community_user.id）',
  `name` varchar(64) NOT NULL COMMENT '星系名称',
  `slug` varchar(64) NOT NULL COMMENT '星系别名（URL slug）',
  `description` varchar(512) DEFAULT NULL COMMENT '星系简介',
  `cover_url` varchar(512) DEFAULT NULL COMMENT '星系封面 URL',
  `join_mode` varchar(16) NOT NULL DEFAULT 'OPEN' COMMENT '入群模式：OPEN / APPROVAL',
  `reason` varchar(500) NOT NULL COMMENT '建系申请理由',
  `status` varchar(16) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING / APPROVED / REJECTED',
  `reject_reason` varchar(200) DEFAULT NULL COMMENT '拒绝理由（仅 REJECTED）',
  `resolved_by` varchar(64) DEFAULT NULL COMMENT '处理人（admin 登录 id）',
  `created_galaxy_id` varchar(36) DEFAULT NULL COMMENT '审批通过后生成的星系 id',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（UTC）',
  `resolved_at` timestamp NULL DEFAULT NULL COMMENT '处理时间（UTC）',
  PRIMARY KEY (`id`),
  KEY `idx_galaxy_app_status` (`status`, `created_at`),
  KEY `idx_galaxy_app_applicant` (`applicant_id`, `created_at`),
  KEY `idx_galaxy_app_slug` (`slug`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='社区星系创建申请';
