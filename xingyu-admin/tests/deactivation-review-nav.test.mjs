import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('审核与治理包含恢复队列入口与路由', () => {
  const nav = readFileSync(resolve(root, 'src/config/navigation.ts'), 'utf8')
  assert.match(nav, /label: '恢复队列'/)
  assert.match(nav, /icon: 'LockOpenOutline'/)
  assert.match(nav, /key: '\/community\/moderation\/deactivation'/)
  const router = readFileSync(resolve(root, 'src/router/index.ts'), 'utf8')
  assert.match(router, /path: 'community\/moderation\/deactivation'/)
  assert.match(router, /views\/community\/deactivation\/index\.vue/)
})

test('恢复队列页只处理申请，邮件模板指向基础与安全', () => {
  const page = readFileSync(resolve(root, 'src/views/community/deactivation/index.vue'), 'utf8')
  assert.match(page, /恢复队列/)
  assert.match(page, /\/system\/config\?tab=email/)
  assert.doesNotMatch(page, /configGroupApi/)
  assert.doesNotMatch(page, /n-tab-pane/)
  assert.match(page, /deactivationApi\.approve/)
  assert.match(page, /deactivationApi\.reject/)
})
