-- 回滚 V069：恢复脚手架菜单展示名（组织架构页名仍由 V066 维护）
SET NAMES utf8mb4;

UPDATE `sys_menu` SET `name` = '系统管理' WHERE `id` = 1 AND `name` = '系统运维';
UPDATE `sys_menu` SET `name` = '用户管理' WHERE `path` = '/system/user' AND `name` = '平台账号';
UPDATE `sys_menu` SET `name` = '角色管理' WHERE `path` = '/system/role' AND `name` = '角色权限';
UPDATE `sys_menu` SET `name` = '菜单管理' WHERE `path` = '/system/menu' AND `name` = '菜单权限';
UPDATE `sys_menu` SET `name` = '系统配置' WHERE `path` = '/system/config' AND `name` = '基础与安全';
UPDATE `sys_menu` SET `name` = '组织管理' WHERE `path` = '/org' AND `name` = '组织';
UPDATE `sys_menu` SET `name` = '新增部门' WHERE `permission` = 'sys:dept:add' AND `name` = '新增组织';
UPDATE `sys_menu` SET `name` = '编辑部门' WHERE `permission` = 'sys:dept:edit' AND `name` = '编辑组织';
UPDATE `sys_menu` SET `name` = '删除部门' WHERE `permission` = 'sys:dept:delete' AND `name` = '删除组织';
UPDATE `sys_menu` SET `name` = '部门列表' WHERE `permission` = 'sys:dept:list' AND `name` = '组织列表' AND `type` = 3;
