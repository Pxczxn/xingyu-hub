import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(resolve(root, 'src/views/message/notice/index.vue'), 'utf8')
const layout = readFileSync(resolve(root, 'src/layout/index.vue'), 'utf8')

test('system notice no longer offers 公告 as a notice type', () => {
  assert.equal(page.includes("label: '公告'"), false)
  assert.equal(page.includes('noticeTypeOptions'), false)
  assert.equal(page.includes("placeholder=\"请选择类型\""), false)
  assert.equal(page.includes('key: \'noticeType\''), false)
  assert.match(page, /noticeType:\s*1/)
  assert.match(page, /to="\/community\/operations\/announcements"/)
  assert.match(page, />公告中心</)
  assert.equal(page.includes('按部门'), false)
  assert.match(page, /按组织（仅邮件\/Webhook）/)
})

test('header inbox labels sys_notice as 通知, not 公告', () => {
  assert.equal(layout.includes("item.noticeType === 1 ? '通知' : '公告'"), false)
  assert.match(layout, /<n-tag type="info" size="small">通知<\/n-tag>/)
})
