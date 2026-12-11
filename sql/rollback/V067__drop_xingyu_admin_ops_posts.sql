-- 回退 V067：删除运营岗位种子，恢复原岗位层级。
SET NAMES utf8mb4;

DELETE FROM `sys_post` WHERE `id` IN (9, 10, 11, 12, 13, 14, 15);

UPDATE `sys_post` SET `parent_id` = 6 WHERE `id` = 2;
UPDATE `sys_post` SET `parent_id` = 2 WHERE `id` = 3;
UPDATE `sys_post` SET `parent_id` = 1 WHERE `id` = 6;
UPDATE `sys_post` SET `parent_id` = 6 WHERE `id` = 4;
