-- V067：补齐星语后台运营岗位（职责标签，不授予权限）
--
-- 不新增 sys_role；社区成员称呼不写进后台权限角色。
SET NAMES utf8mb4;

UPDATE `sys_post` SET `parent_id` = 1 WHERE `id` IN (2, 3, 6);
UPDATE `sys_post` SET `parent_id` = 2 WHERE `id` = 4;

INSERT INTO `sys_post` (`id`, `parent_id`, `post_code`, `post_name`, `sort`, `status`, `remark`, `deleted`)
VALUES
  (9,  6, 'content_ops', '内容运营', 10, 1, '文章、动态、系列', 0),
  (10, 6, 'editor', '内容编辑', 11, 1, '指南、公告与文案', 0),
  (11, 6, 'moderator', '内容审核', 12, 1, '审核队列', 0),
  (12, 6, 'governance', '社区治理', 13, 1, '举报、申诉、封禁', 0),
  (13, 6, 'events', '活动运营', 14, 1, '活动与投稿', 0),
  (14, 6, 'galaxy_ops', '星系运营', 15, 1, '星系协作与治理', 0),
  (15, 6, 'support', '用户支持', 16, 1, '账号与咨询', 0)
ON DUPLICATE KEY UPDATE
  `parent_id` = VALUES(`parent_id`),
  `post_name` = VALUES(`post_name`),
  `sort` = VALUES(`sort`),
  `remark` = VALUES(`remark`),
  `deleted` = 0;
