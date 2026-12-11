-- V072: 作品级协作邀请与成员作用域（ARTICLE / SERIES / SPACE）
SET NAMES utf8mb4;

ALTER TABLE `collaboration_invite`
  ADD COLUMN `target_type` varchar(16) NOT NULL DEFAULT 'SPACE' COMMENT '协作对象类型（ARTICLE/SERIES/SPACE）' AFTER `token`,
  ADD COLUMN `target_id` varchar(36) DEFAULT NULL COMMENT '协作对象标识' AFTER `target_type`,
  ADD COLUMN `status` varchar(16) NOT NULL DEFAULT 'ACTIVE' COMMENT '邀请状态（ACTIVE/REVOKED）' AFTER `expires_at`;

ALTER TABLE `collaboration_member`
  ADD COLUMN `target_type` varchar(16) NOT NULL DEFAULT 'SPACE' COMMENT '协作对象类型（ARTICLE/SERIES/SPACE）' AFTER `role`,
  ADD COLUMN `target_id` varchar(36) NOT NULL DEFAULT '' COMMENT '协作对象标识' AFTER `target_type`,
  ADD COLUMN `note` varchar(512) DEFAULT NULL COMMENT '协作备注/缘由' AFTER `target_id`,
  DROP INDEX `uk_collaboration_member_pair`,
  ADD UNIQUE KEY `uk_collaboration_member_scope` (`owner_id`, `member_id`, `target_type`, `target_id`);
