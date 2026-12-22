-- V075: 官方星系补星主
--
-- 背景：V004 种子只创建了官方星系（seed_key='official-xingyu'），没有创建任何
-- 成员。星主语义（GalaxyRoleSupport 的 OWNER > ADMIN > EDITOR > AUTHOR）在后续
-- 治理阶段才落地，官方星系因此一直处于「无主」状态：站长自己加入也只能拿到
-- 默认 MEMBER（=AUTHOR），前端星主标识缺失、星系工作台全量权限不可达。
--
-- 规则：官方星系尚无 OWNER 成员时，把**最早注册**的社区用户立为星主
-- （site owner 是第一个注册的人；包含补入会）。官方星系已有 OWNER 时本迁移
-- 完全空转，可安全重放（rebuild 脚本全量重放迁移序列）。
--
-- 边界：fresh 库在迁移时刻还没有任何社区用户（社区用户全部产生于运行时），
-- 本迁移在 fresh 库上空转——站长注册后需按同一规则补立星主（或由应用侧
-- 后续接管该语义）。本迁移只做数据修复，不改任何表结构。

-- 1) 最早注册的用户已是官方星系成员：角色升为 OWNER。
--    「已有 OWNER」判定用派生表：MySQL 多表 UPDATE 的子查询不能直接引用
--    目标表 galaxy_member（ERROR 1093），派生表会物化、绕开该限制。
UPDATE galaxy_member gm
JOIN galaxy g ON g.id = gm.galaxy_id
JOIN community_user cu
  ON cu.id = (SELECT cu2.id FROM community_user cu2 ORDER BY cu2.created_at ASC, cu2.id ASC LIMIT 1)
LEFT JOIN (SELECT galaxy_id FROM galaxy_member WHERE role = 'OWNER') existing_owner
  ON existing_owner.galaxy_id = g.id
SET gm.role = 'OWNER'
WHERE g.seed_key = 'official-xingyu'
  AND gm.user_id = cu.id
  AND gm.role <> 'OWNER'
  AND existing_owner.galaxy_id IS NULL;

-- 2) 最早注册的用户尚未加入官方星系：补一条 OWNER 成员行。
INSERT INTO galaxy_member (id, galaxy_id, user_id, role, joined_at)
SELECT UUID(), g.id, cu.id, 'OWNER', CURRENT_TIMESTAMP
FROM galaxy g
JOIN community_user cu
  ON cu.id = (SELECT cu2.id FROM community_user cu2 ORDER BY cu2.created_at ASC, cu2.id ASC LIMIT 1)
WHERE g.seed_key = 'official-xingyu'
  AND NOT EXISTS (
      SELECT 1 FROM galaxy_member gm
      WHERE gm.galaxy_id = g.id AND gm.role = 'OWNER'
  )
  AND NOT EXISTS (
      SELECT 1 FROM galaxy_member gm
      WHERE gm.galaxy_id = g.id AND gm.user_id = cu.id
  );
