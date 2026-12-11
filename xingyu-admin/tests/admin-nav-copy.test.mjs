import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const router = readFileSync(resolve(root, 'src/router/index.ts'), 'utf8')
const nav = readFileSync(resolve(root, 'src/config/navigation.ts'), 'utf8')
const users = readFileSync(resolve(root, 'src/views/community/users/index.vue'), 'utf8')
const menu = readFileSync(resolve(root, 'src/views/system/menu/index.vue'), 'utf8')
const moderation = readFileSync(resolve(root, 'src/views/community/moderation/index.vue'), 'utf8')
const notice = readFileSync(resolve(root, 'src/views/message/notice/index.vue'), 'utf8')
const role = readFileSync(resolve(root, 'src/views/system/role/index.vue'), 'utf8')
const menuSeed = readFileSync(resolve(root, '../sql/V069__xingyu_admin_menu_labels.sql'), 'utf8')

test('router tab titles match Xingyu navigation labels', () => {
  assert.match(router, /path: 'dashboard'[\s\S]*?title: '运营总览'/)
  assert.match(router, /path: 'system\/user'[\s\S]*?title: '平台账号'/)
  assert.match(router, /path: 'system\/role'[\s\S]*?title: '角色权限'/)
  assert.match(router, /path: 'system\/menu'[\s\S]*?title: '菜单权限'/)
  assert.match(router, /path: 'system\/config'[\s\S]*?title: '基础与安全'/)
  assert.match(nav, /label: '平台账号'/)
  assert.match(nav, /'\/system\/user': '平台账号'/)
  assert.match(router, /path: 'org\/dept'[\s\S]*?title: '组织架构'/)
  assert.match(router, /path: 'org\/post'[\s\S]*?title: '岗位'/)
  assert.match(nav, /label: '组织架构'/)
  assert.match(nav, /'\/org\/dept': '组织架构'/)
  assert.equal(router.includes("title: '用户管理'"), false)
  assert.equal(router.includes("title: '角色管理'"), false)
  assert.equal(router.includes("title: '运营概览'"), false)
})

test('sys_menu seed aligns console labels without inventing community identities', () => {
  assert.match(menuSeed, /SET `name` = '平台账号'/)
  assert.match(menuSeed, /SET `name` = '角色权限'/)
  assert.match(menuSeed, /SET `name` = '菜单权限'/)
  assert.match(menuSeed, /SET `name` = '基础与安全'/)
  assert.match(menuSeed, /SET `name` = '系统运维'/)
  assert.match(menuSeed, /SET `name` = '新增组织'/)
  assert.equal(/星友|寻星者/.test(menuSeed), false)
})

test('notice and role copy use 组织, not 部门', () => {
  assert.match(notice, /按组织（仅邮件\/Webhook）/)
  assert.match(notice, /label="选择组织"/)
  assert.equal(notice.includes('按部门'), false)
  assert.match(role, /本组织数据权限/)
  assert.match(role, /本组织及以下数据权限/)
  assert.equal(role.includes('本部门'), false)
})

test('community users and governance headings match Xingyu ops IA', () => {
  assert.match(users, /社区空间 \/ 社区用户/)
  assert.equal(users.includes('用户管理'), false)
  assert.match(menu, /<h1>菜单权限<\/h1>/)
  assert.match(moderation, /<h1>治理案件<\/h1>/)
})
