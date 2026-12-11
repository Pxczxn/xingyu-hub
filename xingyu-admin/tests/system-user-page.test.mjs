import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(resolve(root, 'src/views/system/user/index.vue'), 'utf8')
const orgSeed = readFileSync(resolve(root, '../sql/V066__xingyu_admin_org_seed.sql'), 'utf8')
const postSeed = readFileSync(resolve(root, '../sql/V067__xingyu_admin_ops_posts.sql'), 'utf8')
const retirePosts = readFileSync(resolve(root, '../sql/V068__drop_engineering_admin_posts.sql'), 'utf8')

test('system user actions use Xingyu table-action helpers instead of scaffold solid buttons', () => {
  assert.match(page, /renderEditAction\(\(\) => handleEdit\(row\)\)/)
  assert.match(page, /renderDangerAction\(\(\) => handleDelete\(row\), '删除'\)/)
  assert.match(page, /renderMoreAction\(\)/)
  assert.match(page, /renderTableActionCell\(buttons\)/)
  assert.match(page, /colLayout\('action3'\)/)
  assert.equal(/h\(\s*NButton,\s*\{\s*size:\s*'small',\s*type:\s*'error'/.test(page), false)
})

test('admin org seed is Xingyu tree without mapping depts to galaxies', () => {
  assert.match(orgSeed, /SET `dept_name` = '星语' WHERE `id` = 1/)
  assert.match(orgSeed, /SET `dept_name` = '社区运营' WHERE `id` = 4/)
  assert.match(orgSeed, /`id` IN \(5, 6, 7, 8\)/)
  assert.equal(/星系/.test(orgSeed), false)
})

test('platform account form splits console role from ops posts', () => {
  assert.match(page, /label="后台角色"/)
  assert.match(page, /placeholder="后台权限，决定能否登录"/)
  assert.match(page, /placeholder="运营职责，可多选"/)
  assert.equal(/星友|寻星者/.test(page), false)
})

test('ops post seed covers community duties and does not insert sys_role identities', () => {
  assert.match(postSeed, /内容审核/)
  assert.match(postSeed, /社区治理/)
  assert.match(postSeed, /活动运营/)
  assert.match(postSeed, /星系运营/)
  assert.match(postSeed, /用户支持/)
  assert.equal(/INSERT INTO `sys_role`/.test(postSeed), false)
})

test('engineering titles are retired from admin posts', () => {
  assert.match(retirePosts, /`post_id` IN \(2, 3, 4\)/)
  assert.match(retirePosts, /'cto', 'pm', 'dev'/)
  assert.match(retirePosts, /`deleted` = 1/)
})

test('system user org field uses Xingyu 所属组织, not 归属部门 or 星系', () => {
  assert.match(page, /label="所属组织"/)
  assert.match(page, /placeholder="请选择所属组织"/)
  assert.match(page, /title: '组织'/)
  assert.equal(page.includes('归属部门'), false)
  assert.equal(/所属星系|归属星系/.test(page), false)
})

test('system user cells render through table-cells helpers', () => {
  assert.match(page, /renderDateTime\(row\.createTime\)/)
  assert.match(page, /renderStatusTag\(String\(row\.status\)/)
  assert.match(page, /renderStatusTag\(row\.userType/)
  assert.match(page, /cellText\(row\.deptName\)/)
  assert.match(page, /cellText\(row\.nickname\)/)
})
