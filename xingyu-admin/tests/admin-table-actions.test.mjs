import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const viewsRoot = resolve(root, 'src/views')
const tableCells = readFileSync(resolve(root, 'src/utils/table-cells.ts'), 'utf8')
const styles = readFileSync(resolve(root, 'src/styles/index.scss'), 'utf8')
const tableLayout = readFileSync(resolve(root, 'src/utils/table-layout.ts'), 'utf8')

function walkVue(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walkVue(full))
    else if (name.endsWith('.vue')) out.push(full)
  }
  return out
}

const scaffoldSolid = /h\(\s*NButton,\s*\{[^}]*size:\s*'small'[^}]*type:\s*'error'/s
const scaffoldNaked = /h\(\s*NButton,\s*\{[^}]*size:\s*'small'/s

test('action2 is sized for two compact chip buttons', () => {
  const action2 = tableLayout.match(/action2:\s*\{\s*width:\s*(\d+),\s*minWidth:\s*(\d+)/)
  assert.ok(action2, 'action2 preset missing')
  assert.ok(Number(action2[1]) >= 156 && Number(action2[1]) <= 176, `action2 width ${action2[1]} should fit two compact chips`)
  assert.ok(Number(action2[2]) >= 144, `action2 minWidth ${action2[2]} too narrow`)
})

test('table action helper wraps Naive buttons in a typed chip shell', () => {
  assert.match(tableCells, /'table-action-btn'/)
  assert.match(tableCells, /table-action-btn--\$\{type\}/)
  assert.match(tableCells, /table-action-btn--icon-only/)
  assert.match(tableCells, /loading/)
  assert.match(tableCells, /export function renderEditAction/)
  assert.match(tableCells, /export function renderDangerAction/)
  assert.match(tableCells, /export function renderMoreAction/)
  assert.match(styles, /padding-inline:\s*6px/)
  assert.match(styles, /&--icon-only/)
  const actionCell = styles.match(/\.table-action-cell[\s\S]*?\.table-action-btn/)?.[0] ?? ''
  assert.equal(/width:\s*max-content/.test(actionCell), false, 'max-content on action cells explodes fixed tables')
  assert.match(styles, /\.n-data-table-base-table\s*\{[^}]*width:\s*100%[^}]*min-width:\s*100%/s)
  assert.match(styles, /&--success\s*\{/)
  assert.match(styles, /&--warning\s*\{/)
  assert.match(styles, /&--info\s*\{/)
})

test('admin views no longer render scaffold solid table NButtons', () => {
  const hits = []
  for (const file of walkVue(viewsRoot)) {
    const source = readFileSync(file, 'utf8')
    if (scaffoldSolid.test(source) || scaffoldNaked.test(source)) {
      hits.push(file.replace(root, '').replaceAll('\\', '/'))
    }
  }
  assert.deepEqual(hits, [])
})

test('remaining table action columns go through Xingyu helpers', () => {
  const pages = [
    'src/views/system/role/index.vue',
    'src/views/system/menu/index.vue',
    'src/views/system/dict/index.vue',
    'src/views/system/file-config/index.vue',
    'src/views/system/customer/index.vue',
    'src/views/log/loginlog/index.vue',
    'src/views/log/operlog/index.vue',
    'src/views/monitor/online/index.vue',
    'src/views/monitor/job/index.vue',
    'src/views/monitor/cache/index.vue',
    'src/views/message/notice/index.vue',
    'src/views/tool/gen/index.vue',
    'src/views/community/events/index.vue'
  ]
  for (const rel of pages) {
    const source = readFileSync(resolve(root, rel), 'utf8')
    assert.match(source, /renderTableActionCell/, `${rel} missing action cell`)
    assert.match(
      source,
      /renderEditAction|renderDangerAction|renderTableActionButton/,
      `${rel} missing Xingyu action helper`
    )
  }
})
