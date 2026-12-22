-- V069：管理端菜单展示名与侧栏信息架构对齐
--
-- 只改 sys_menu.name；不改 path、permission、type。
-- 幂等：按 path / permission 覆盖，兼容已手工改过的名称。
SET NAMES utf8mb4;

UPDATE `sys_menu`
SET `name` = '系统运维'
WHERE `id` = 1 AND `name` IN ('系统管理', '系统运维');

UPDATE `sys_menu`
SET `name` = '平台账号'
WHERE `path` = '/system/user' AND `name` IN ('用户管理', '平台账号');

UPDATE `sys_menu`
SET `name` = '角色权限'
WHERE `path` = '/system/role' AND `name` IN ('角色管理', '角色权限');

UPDATE `sys_menu`
SET `name` = '菜单权限'
WHERE `path` = '/system/menu' AND `name` IN ('菜单管理', '菜单权限');

UPDATE `sys_menu`
SET `name` = '基础与安全'
WHERE `path` = '/system/config' AND `name` IN ('系统配置', '基础与安全');

UPDATE `sys_menu`
SET `name` = '组织'
WHERE `path` = '/org' AND `name` IN ('组织管理', '组织');

UPDATE `sys_menu`
SET `name` = '新增组织'
WHERE `permission` = 'sys:dept:add' AND `name` IN ('新增部门', '新增组织');

UPDATE `sys_menu`
SET `name` = '编辑组织'
WHERE `permission` = 'sys:dept:edit' AND `name` IN ('编辑部门', '编辑组织');

UPDATE `sys_menu`
SET `name` = '删除组织'
WHERE `permission` = 'sys:dept:delete' AND `name` IN ('删除部门', '删除组织');

UPDATE `sys_menu`
SET `name` = '组织列表'
WHERE `permission` = 'sys:dept:list' AND `name` IN ('部门列表', '组织列表') AND `type` = 3;
