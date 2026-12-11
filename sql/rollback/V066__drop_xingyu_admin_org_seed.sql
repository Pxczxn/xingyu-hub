-- 回退 V066：恢复脚手架部门/岗位名称，并恢复测试节点。
SET NAMES utf8mb4;

UPDATE `sys_dept` SET `dept_name` = '火星网络科技', `deleted` = 0 WHERE `id` = 1;
UPDATE `sys_dept` SET `dept_name` = '技术部', `deleted` = 0 WHERE `id` = 2;
UPDATE `sys_dept` SET `dept_name` = '产品部', `deleted` = 0 WHERE `id` = 3;
UPDATE `sys_dept` SET `dept_name` = '运营部', `deleted` = 0 WHERE `id` = 4;
UPDATE `sys_dept` SET `deleted` = 0 WHERE `id` IN (5, 6, 7, 8);

UPDATE `sys_post` SET `post_name` = '董事长', `remark` = '公司董事长' WHERE `id` = 1;
UPDATE `sys_post` SET `post_name` = '技术总监' WHERE `id` = 2;
UPDATE `sys_post` SET `post_name` = '产品经理' WHERE `id` = 3;
UPDATE `sys_post` SET `post_name` = '开发工程师' WHERE `id` = 4;
UPDATE `sys_post` SET `post_name` = '总经理' WHERE `id` = 6;
UPDATE `sys_post` SET `deleted` = 0 WHERE `id` = 8;
UPDATE `sys_post` SET `deleted` = 1 WHERE `id` = 7;

UPDATE `sys_menu`
SET `name` = '部门管理'
WHERE `path` = '/org/dept';
