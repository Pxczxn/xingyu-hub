import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(resolve(root, 'src/views/system/config/index.vue'), 'utf8')

test('邮件配置集中全部正文模板且隐藏独立邮件模板 tab', () => {
  assert.match(page, /group\.groupCode !== 'emailTemplate'/)
  assert.match(page, /title="发信通道"/)
  assert.match(page, /title="邮件正文"/)
  assert.match(page, /id: 'otp'/)
  assert.match(page, /id: 'account'/)
  assert.match(page, /id: 'security'/)
  assert.match(page, /configs\.emailTemplate\[field\.key\]/)
  assert.match(page, /key: 'verifyCode'/)
  assert.match(page, /key: 'resetPassword'/)
  assert.match(page, /key: 'verifyEmail'/)
  assert.match(page, /key: 'passwordResetLink'/)
  assert.match(page, /key: 'welcome'/)
  assert.match(page, /key: 'emailChangeAlert'/)
  assert.match(page, /key: 'accountDeactivation'/)
  assert.match(page, /configGroupApi\.save\('emailTemplate', configs\.emailTemplate\)/)
  assert.doesNotMatch(page, /v-else-if="group\.groupCode === 'emailTemplate'"/)
})

test('邮件正文用 modal 按组编辑且可调有效期', () => {
  assert.match(page, /class="email-modal"/)
  assert.match(page, /emailTemplateGroup/)
  assert.match(page, /\{验证码\}/)
  assert.match(page, /\{有效期\}/)
  assert.match(page, /\{链接\}/)
  assert.match(page, /\{站点名称\}/)
  assert.match(page, /\{新邮箱\}/)
  assert.match(page, /\{用户名\}/)
  assert.match(page, /\['\{link\}', '\{链接\}'\]/)
  assert.match(page, /expireKey: 'verifyCodeExpireMinutes'/)
  assert.match(page, /expireKey: 'resetPasswordExpireMinutes'/)
  assert.match(page, /expireKey: 'accountDeactivationExpireMinutes'/)
  assert.match(page, /n-input-number/)
  assert.match(page, /@click="emailTemplateGroup = group.id"/)
})

test('邮件配置卡片随内容增高', () => {
  assert.match(page, /page-container--scroll > \.config-card/)
  assert.match(page, /overflow: visible/)
})

test('邮件配置发信通道与正文左右分栏', () => {
  assert.match(page, /grid-template-columns: minmax\(0, 1\.15fr\) minmax\(280px, 0\.85fr\)/)
  assert.match(page, /@media \(max-width: 960px\)/)
})
