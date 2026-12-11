import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(resolve(root, 'src/views/system/role/index.vue'), 'utf8')

test('role table uses the two-button action column preset', () => {
  assert.match(page, /colLayout\('action2'\)/)
})

test('role admin page does not offer delete on the built-in admin role', () => {
  assert.match(page, /hasPermission\('sys:role:delete'\) && row\.code !== 'admin'/)
  assert.match(page, /系统内置管理员角色不可删除/)
})
