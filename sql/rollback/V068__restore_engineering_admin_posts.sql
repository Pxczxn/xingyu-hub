-- 回退 V068：恢复技术负责人、产品经理、开发工程师。
SET NAMES utf8mb4;

UPDATE `sys_post`
SET `deleted` = 0
WHERE `id` IN (2, 3, 4);
