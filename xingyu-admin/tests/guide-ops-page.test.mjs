import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(resolve(root, 'src/views/community/guides/index.vue'), 'utf8')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))

test('guide ops page no longer shows a 前台 field or column', () => {
  assert.equal(page.includes('前台'), false)
  assert.equal(page.includes('publicGuidePath'), false)
  assert.equal(page.includes('publicPath'), false)
})

test('guide body uses a simple Markdown source textarea, not Crepe', () => {
  assert.match(page, /data-testid="guide-body-source"/)
  assert.match(page, /type="textarea"/)
  assert.match(page, />导入</)
  assert.match(page, /width:\s*100%\s*!important/)
  assert.match(page, /guide-body-shell/)
  assert.match(page, /flex-direction:\s*column/)
  assert.match(page, /style="width: 100%"/)
  assert.equal(page.includes('GuideMarkdownEditor'), false)
  assert.equal(page.includes('@milkdown/crepe'), false)
  assert.equal(page.includes('new Crepe'), false)
  assert.equal(existsSync(resolve(root, 'src/views/community/guides/GuideMarkdownEditor.vue')), false)
  assert.equal(pkg.dependencies?.['@milkdown/crepe'], undefined)
  assert.equal(pkg.dependencies?.['@milkdown/kit'], undefined)
})

test('guide edit modal puts read-only preview in the full right column', () => {
  assert.match(page, /guide-edit-layout/)
  assert.match(page, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)/)
  assert.match(page, /guide-edit-layout__preview/)
  assert.match(page, /data-testid="guide-modal-preview"/)
  assert.match(page, /aria-readonly="true"/)
  assert.match(page, /renderGuideMarkdownPreview/)
})

test('guide editor uses a Feishu-style selection bubble and slash insert menu', () => {
  assert.match(page, /data-testid="guide-format-bubble"/)
  assert.match(page, /data-testid="guide-slash-menu"/)
  assert.match(page, /输入 \/ 快速插入内容/)
  assert.match(page, /slashTokenAt/)
  assert.match(page, /applySlashItem/)
  assert.match(page, /resolveEditorAction/)
  assert.match(page, /onBodyKeydown/)
  assert.match(page, /title="加粗 Ctrl\+B"/)
  assert.equal(page.includes('data-testid="guide-format-bar"'), false)
})

test('guide edit modal keeps title/slug and sort/status/import on two rows', () => {
  assert.match(page, /guide-edit-layout__row/)
  assert.match(page, /guide-edit-layout__import/)
  const rowCount = page.split('guide-edit-layout__row').length - 1
  assert.ok(rowCount >= 2)
  assert.match(page, /\.guide-edit-layout\s*\{[^}]*overflow:\s*hidden/s)
  assert.match(page, /\.guide-edit-modal\.n-card\s*\{[^}]*overflow:\s*hidden/s)
  assert.match(page, /\.guide-edit-modal\s+\.n-card__content\s*\{[^}]*overflow:\s*hidden/s)
  assert.match(page, /\.guide-edit-modal\s+\.n-card__footer\s*\{[^}]*z-index:\s*1/s)
})

test('guide ops actions column has edit and delete, rules slug has no delete', () => {
  assert.match(page, /renderEditAction\(\(\) => openEdit\(row\)\)/)
  assert.match(page, /renderDangerAction\(\(\) => confirmDelete\(row\), '删除'\)/)
  assert.match(page, /isCommunityRulesSlug\(row\.slug\)\s*\?\s*null/)
  assert.match(page, /colLayout\('action2'\)/)
  assert.match(page, /guidePageApi\.delete\(row\.id\)/)
  assert.match(page, /confirmDelete/)
})

const styles = readFileSync(resolve(root, 'src/styles/index.scss'), 'utf8')
const tableCells = readFileSync(resolve(root, 'src/utils/table-cells.ts'), 'utf8')
const guideApi = readFileSync(resolve(root, 'src/api/guide-pages.ts'), 'utf8')

test('table action buttons wrap in a stable chip shell', () => {
  assert.match(tableCells, /'table-action-btn'/)
  assert.match(tableCells, /table-action-btn--\$\{type\}/)
  assert.match(tableCells, /table-action-btn--icon-only/)
  assert.equal(/\.n-button--quaternary-type\b/.test(styles), false)
  assert.match(styles, /\.table-action-btn\s*\{[^}]*border:\s*1px solid var\(--xingyu-border\)/s)
  assert.match(styles, /\.table-action-btn\s*\{[^}]*background:\s*#f7f7fb/s)
  assert.match(styles, /&--primary\s*\{[^}]*background:\s*var\(--xingyu-violet-soft\)/s)
  const override = styles.match(/\.table-action-btn\s+\.n-button\.n-button--primary-type\s*\{[^}]+\}/s)?.[0]
  assert.ok(override, 'wrapped primary override missing')
  assert.match(override, /background-color:\s*transparent\s*!important/)
  const solidIdx = styles.indexOf('.n-button--primary-type {\n  --n-color: var(--xingyu-violet)')
  const overrideIdx = styles.indexOf('.table-action-btn .n-button.n-button--primary-type')
  assert.ok(solidIdx >= 0 && overrideIdx > solidIdx, 'wrapper override must come after solid primary')
})

test('guide page API exposes delete', () => {
  assert.match(guideApi, /delete\(pageId: string\):\s*Promise<void>/)
  assert.match(guideApi, /method:\s*'delete'/)
})
