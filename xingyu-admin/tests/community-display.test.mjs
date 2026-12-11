import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const display = readFileSync(resolve(root, 'src/utils/community-display.ts'), 'utf8')
const page = readFileSync(resolve(root, 'src/views/community/users/index.vue'), 'utf8')

test('community user identity labels use Xingyu 星友, not 普通用户', () => {
  assert.match(display, /user:\s*'星友'/)
  assert.match(display, /member:\s*'星友'/)
  assert.match(display, /label:\s*'星友',\s*value:\s*'user'/)
  assert.equal(display.includes('普通用户'), false)
  assert.equal(display.includes('普通成员'), false)
})

test('community users page renders identity through formatCommunityUserRole', () => {
  assert.match(page, /formatCommunityUserRole\(row\.role\)/)
  assert.match(page, /COMMUNITY_USER_ROLE_FILTER_OPTIONS/)
})
