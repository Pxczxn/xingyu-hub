-- V066：把脚手架部门/岗位种子改成星语后台组织
--
-- 不改 sys_dept 结构；后台组织树保持独立，不改成社区兴趣共同体。
-- 幂等：按主键覆盖名称；测试节点仅软删。
SET NAMES utf8mb4;

UPDATE `sys_dept` SET `dept_name` = '星语' WHERE `id` = 1;
UPDATE `sys_dept` SET `dept_name` = '技术' WHERE `id` = 2;
UPDATE `sys_dept` SET `dept_name` = '产品' WHERE `id` = 3;
UPDATE `sys_dept` SET `dept_name` = '社区运营' WHERE `id` = 4;
UPDATE `sys_dept` SET `deleted` = 1 WHERE `id` IN (5, 6, 7, 8) AND `deleted` = 0;

UPDATE `sys_post` SET `post_name` = '负责人', `remark` = '星语后台负责人' WHERE `id` = 1;
UPDATE `sys_post` SET `post_name` = '技术负责人' WHERE `id` = 2;
UPDATE `sys_post` SET `post_name` = '产品经理' WHERE `id` = 3;
UPDATE `sys_post` SET `post_name` = '开发工程师' WHERE `id` = 4;
UPDATE `sys_post` SET `post_name` = '运营负责人' WHERE `id` = 6;
UPDATE `sys_post` SET `deleted` = 1 WHERE `id` IN (7, 8) AND `deleted` = 0;

UPDATE `sys_menu`
SET `name` = '组织架构'
WHERE `path` = '/org/dept' AND `name` IN ('部门管理', '组织架构');
