-- V070：系列分类字段与已有公开系列回填
SET NAMES utf8mb4;

ALTER TABLE `series`
  ADD COLUMN `category` varchar(64) DEFAULT NULL COMMENT '系列分类' AFTER `description`,
  ADD KEY `idx_series_status_category` (`status`, `category`, `updated_at`);

UPDATE `series` SET `category` = '后端架构' WHERE `id` IN ('series-001', 'series-002', 'series-011', 'series-012') AND `category` IS NULL;
UPDATE `series` SET `category` = '前端开发' WHERE `id` IN ('series-003', 'series-004') AND `category` IS NULL;
UPDATE `series` SET `category` = 'Python 与数据' WHERE `id` IN ('series-005', 'series-006') AND `category` IS NULL;
UPDATE `series` SET `category` = '云原生与运维' WHERE `id` IN ('series-007', 'series-008') AND `category` IS NULL;
UPDATE `series` SET `category` = '数据库' WHERE `id` IN ('series-009', 'series-010') AND `category` IS NULL;
UPDATE `series` SET `category` = '移动开发' WHERE `id` IN ('series-013', 'series-014') AND `category` IS NULL;
UPDATE `series` SET `category` = '人工智能' WHERE `id` IN ('series-015', 'series-016') AND `category` IS NULL;
UPDATE `series` SET `category` = '网络安全' WHERE `id` IN ('series-017', 'series-018') AND `category` IS NULL;
UPDATE `series` SET `category` = '全栈开发' WHERE `id` IN ('series-019', 'series-020') AND `category` IS NULL;
UPDATE `series` SET `category` = '随笔文学' WHERE `status` = 'ACTIVE' AND `category` IS NULL AND `title` LIKE '%慢信%';
