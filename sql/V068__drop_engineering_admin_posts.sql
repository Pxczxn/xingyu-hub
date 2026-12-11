-- V068：下线社区后台不需要的工程/产品职级岗
--
-- 保留负责人、运营负责人与 V067 运营职责。
SET NAMES utf8mb4;

DELETE FROM `sys_user_post` WHERE `post_id` IN (2, 3, 4);

UPDATE `sys_post`
SET `deleted` = 1
WHERE `id` IN (2, 3, 4)
  AND `post_code` IN ('cto', 'pm', 'dev');
