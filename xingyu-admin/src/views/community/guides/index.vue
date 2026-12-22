<template>
  <div class="guides-page page-container page-container--scroll">
    <header class="admin-page-heading">
      <div><p class="admin-page-heading__kicker">KNOWLEDGE BASE</p><h1>指南运营</h1><span class="admin-page-heading__description">维护新手文档、创作规范和社区规则。发布后会出现在「星语指南」目录。</span></div>
      <div class="admin-page-heading__actions">
        <span class="guide-count">{{ visiblePages.length }} 篇指南</span>
        <n-button type="primary" class="page-header-action" @click="openCreate">
          <template #icon>
            <n-icon><AddOutline /></n-icon>
          </template>
          新建指南页
        </n-button>
      </div>
    </header>

    <n-card :bordered="false" class="page-list-card">
      <div class="page-list-body">
        <n-space class="toolbar-row" :size="12">
          <n-input v-model:value="keyword" clearable placeholder="搜索标题或别名" style="width: 220px" />
          <n-button secondary @click="load">查询</n-button>
        </n-space>

        <AdminResponsiveTable
          v-if="visiblePages.length || loading"
          v-bind="tableListProps(tableScroll)"
          :columns="displayColumns"
          @update:sorter="handleSorterChange"
          :data="visiblePages"
          :loading="loading"
        />
        <EmptyState v-else title="暂未创建指南" description="创建第一篇指南，为新用户、创作者和星系成员提供明确指引。" />
      </div>
    </n-card>

    <n-modal
      v-model:show="showModal"
      preset="card"
      :title="editing ? '编辑指南' : '新建指南'"
      class="guide-edit-modal"
      style="width: min(1180px, 96vw)"
    >
      <div class="guide-edit-layout">
        <div class="guide-edit-layout__form">
          <n-form ref="formRef" :model="form" :rules="rules" label-placement="left" label-width="48" :show-feedback="false">
            <div class="guide-edit-layout__row">
              <n-form-item label="标题" path="title">
                <n-input v-model:value="form.title" />
              </n-form-item>
              <n-form-item label="别名" path="slug">
                <n-input v-model:value="form.slug" :disabled="!!editing" placeholder="getting-started">
                  <template v-if="isCommunityRulesSlug(form.slug)" #suffix>
                    <n-tag size="small" type="warning">规则</n-tag>
                  </template>
                </n-input>
              </n-form-item>
            </div>
            <div class="guide-edit-layout__row">
              <n-form-item label="排序">
                <n-input-number v-model:value="form.sortOrder" :min="0" style="width: 100%" />
              </n-form-item>
              <n-form-item label="状态">
                <n-select v-model:value="form.status" :options="statusOptions" />
              </n-form-item>
              <div class="guide-edit-layout__import">
                <n-upload
                  :show-file-list="false"
                  accept=".md,.markdown,.txt,text/markdown,text/plain"
                  :custom-request="onImportMarkdown"
                >
                  <n-button>导入</n-button>
                </n-upload>
              </div>
            </div>
            <n-form-item path="body" :show-label="false" class="guide-edit-layout__body">
              <div class="guide-body-shell">
                <div class="guide-format-bar" data-testid="guide-format-bar" @mousedown.prevent>
                  <n-dropdown :options="headingOptions" trigger="click" @select="onHeadingSelect">
                    <button
                      type="button"
                      class="guide-format-bar__btn guide-format-bar__btn--label"
                      :class="{ 'is-active': activeBlock === 'h2' || activeBlock === 'h3' }"
                      title="标题 Ctrl+Alt+2/3"
                      data-testid="guide-toolbar-heading"
                    >
                      {{ activeBlock === 'h2' ? '标题' : activeBlock === 'h3' ? '小标题' : '正文' }} <span class="guide-format-bar__caret">▾</span>
                    </button>
                  </n-dropdown>
                  <span class="guide-format-bar__sep" />
                  <button
                    v-for="item in inlineToolbarItems"
                    :key="item.id"
                    type="button"
                    class="guide-format-bar__btn"
                    :class="{ 'is-active': activeMarks.includes(item.id) }"
                    :title="item.title"
                    :data-testid="`guide-toolbar-${item.id}`"
                    @click="applyFormat(item.spec)"
                    v-html="item.markup"
                  />
                  <span class="guide-format-bar__sep" />
                  <button
                    v-for="item in blockToolbarItems"
                    :key="item.id"
                    type="button"
                    class="guide-format-bar__btn guide-format-bar__btn--label"
                    :class="{ 'is-active': activeBlock === item.id }"
                    :title="item.title"
                    :data-testid="`guide-toolbar-${item.id}`"
                    @click="applyFormat({ linePrefix: item.linePrefix })"
                  >{{ item.label }}</button>
                  <span class="guide-format-bar__hint">选中文字可排版 · 输入 / 插入内容</span>
                </div>
                <n-input
                  ref="bodyInput"
                  v-model:value="form.body"
                  type="textarea"
                  placeholder="输入 / 快速插入内容"
                  :autosize="false"
                  style="width: 100%"
                  class="guide-body-editor__input"
                  data-testid="guide-body-source"
                  @keydown="onBodyKeydown"
                  @keyup="syncOverlays"
                  @mouseup="syncOverlays"
                  @select="syncOverlays"
                  @input="syncOverlays"
                  @scroll="syncOverlays"
                />
                <div
                  v-show="bubble.show"
                  class="guide-format-bubble"
                  :class="{ 'is-below': bubble.below }"
                  data-testid="guide-format-bubble"
                  :style="{ top: `${bubble.top}px`, left: `${bubble.left}px` }"
                  @mousedown.prevent
                >
                  <n-dropdown :options="headingOptions" trigger="click" @select="onHeadingSelect">
                    <button type="button" class="guide-format-bubble__btn" title="标题">H</button>
                  </n-dropdown>
                  <span class="guide-format-bubble__split" />
                  <button type="button" class="guide-format-bubble__btn" :class="{ 'is-active': activeMarks.includes('bold') }" title="加粗 Ctrl+B" data-testid="guide-bubble-bold" @click="applyFormat({ prefix: '**', suffix: '**', placeholder: '加粗' })"><b>B</b></button>
                  <button type="button" class="guide-format-bubble__btn" :class="{ 'is-active': activeMarks.includes('italic') }" title="斜体 Ctrl+I" data-testid="guide-bubble-italic" @click="applyFormat({ prefix: '*', suffix: '*', placeholder: '斜体' })"><i>I</i></button>
                  <button type="button" class="guide-format-bubble__btn" :class="{ 'is-active': activeMarks.includes('strike') }" title="删除线 Ctrl+Shift+X" data-testid="guide-bubble-strike" @click="applyFormat({ prefix: '~~', suffix: '~~', placeholder: '删除线' })"><s>S</s></button>
                  <button type="button" class="guide-format-bubble__btn" :class="{ 'is-active': activeMarks.includes('code') }" title="代码 Ctrl+E" data-testid="guide-bubble-code" @click="applyFormat({ prefix: '`', suffix: '`', placeholder: '代码' })">&lt;/&gt;</button>
                  <button type="button" class="guide-format-bubble__btn" title="链接 Ctrl+K" @click="applyFormat({ prefix: '[', suffix: '](https://)', placeholder: '链接文字' })">🔗</button>
                </div>
                <div
                  v-show="slash.show"
                  class="guide-slash-menu"
                  data-testid="guide-slash-menu"
                  :style="{ top: `${slash.top}px`, left: `${slash.left}px` }"
                  @mousedown.prevent
                >
                  <p class="guide-slash-menu__hint">输入 / 快速插入内容</p>
                  <button
                    v-for="(item, index) in slash.items"
                    :key="item.id"
                    type="button"
                    class="guide-slash-menu__item"
                    :class="{ 'is-active': index === slash.index }"
                    @mouseenter="slash.index = index"
                    @click="pickSlash(item)"
                  >
                    <span class="guide-slash-menu__mark">{{ item.hint }}</span>
                    <span>{{ item.label }}</span>
                  </button>
                </div>
              </div>
            </n-form-item>
          </n-form>
        </div>
        <aside class="guide-edit-layout__preview" aria-label="预览">
          <p class="guide-edit-layout__preview-label">预览</p>
          <div
            class="guide-edit-layout__preview-body"
            data-testid="guide-modal-preview"
            aria-readonly="true"
            v-html="previewHtml"
          />
        </aside>
      </div>
      <template #footer>
        <n-space justify="end">
          <n-button @click="showModal = false">取消</n-button>
          <n-button type="primary" :loading="saving" @click="save">保存</n-button>
        </n-space>
      </template>
    </n-modal>

    <RecordDetailDrawer v-model:show="showDetail" :title="detailTitle" :fields="detailFields" />
  </div>
</template>

<script setup lang="ts">
import { computed, h, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDialog, useMessage, NSpace, NTag, type DataTableColumns, type FormInst, type FormRules, type InputInst } from 'naive-ui'
import { AddOutline } from '@vicons/ionicons5'
import { guidePageApi, type GuidePage } from '@/api/guide-pages'
import { guideUpdatePatch } from './guide-edit-patch.logic.mjs'
import {
  activeBlockKind,
  activeInlineMarks,
  applyEditorAction,
  applySlashItem,
  filterSlashItems,
  insertMarkdown,
  isCommunityRulesSlug,
  readGuideMarkdownFile,
  renderGuideMarkdownPreview,
  resolveEditorAction,
  slashTokenAt,
  toggleLinePrefix
} from './guide-markdown.logic.mjs'
import RecordDetailDrawer from '@/components/community/RecordDetailDrawer.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useContentDetailDrawer } from '@/composables/useCommunityDrawers'
import { useTableSort } from '@/composables/useTableSort'
import { COMMON_CONTENT_STATUS_META } from '@/utils/community-display'
import { renderDangerAction, renderEditAction, renderStatusTag, renderTableActionCell, renderTableLink } from '@/utils/table-cells'
import { cellText, colLayout, compareNumber, tableListProps, tableScrollFromColumns } from '@/utils/table-layout'

const message = useMessage()
const dialog = useDialog()
const route = useRoute()
const loading = ref(false)
const saving = ref(false)
const formRef = ref<FormInst | null>(null)
const bodyInput = ref<InputInst | null>(null)
const pages = ref<GuidePage[]>([])
const keyword = ref('')
const showModal = ref(false)
const editing = ref<GuidePage | null>(null)
const editBaseline = ref<{ title: string; body: string; status: string; sortOrder: number | null } | null>(null)
const form = ref({ title: '', slug: '', body: '', sortOrder: 0 as number | null, status: 'PUBLISHED' })
const rules: FormRules = {
  title: [{ required: true, message: '请输入标题', trigger: ['input', 'blur'] }],
  slug: [{ required: true, message: '请输入别名', trigger: ['input', 'blur'] }],
  body: [{ required: true, message: '请输入正文', trigger: ['input', 'blur'] }]
}
const statusOptions = [
  { label: '已发布', value: 'PUBLISHED' },
  { label: '草稿', value: 'DRAFT' },
  { label: '已归档', value: 'ARCHIVED' }
]

const { showDetail, detailTitle, detailFields, openLocalContent } = useContentDetailDrawer()
const previewHtml = computed(() => renderGuideMarkdownPreview(form.value.body))
const headingOptions = [
  { label: '正文', key: 'p' },
  { label: '标题', key: 'h2' },
  { label: '小标题', key: 'h3' }
]
const bubble = ref({ show: false, top: 0, left: 0, below: false })
const slash = ref({ show: false, top: 0, left: 0, items: filterSlashItems(''), index: 0 })
const activeMarks = ref<string[]>([])
const activeBlock = ref<'p' | 'h2' | 'h3' | 'quote' | 'ul' | 'ol'>('p')
const inlineToolbarItems = [
  { id: 'bold', markup: '<b>B</b>', title: '加粗 Ctrl+B', spec: { prefix: '**', suffix: '**', placeholder: '加粗' } },
  { id: 'italic', markup: '<i>I</i>', title: '斜体 Ctrl+I', spec: { prefix: '*', suffix: '*', placeholder: '斜体' } },
  { id: 'strike', markup: '<s>S</s>', title: '删除线 Ctrl+Shift+X', spec: { prefix: '~~', suffix: '~~', placeholder: '删除线' } },
  { id: 'code', markup: '&lt;/&gt;', title: '代码 Ctrl+E', spec: { prefix: '`', suffix: '`', placeholder: '代码' } },
  { id: 'link', markup: '🔗', title: '链接 Ctrl+K', spec: { prefix: '[', suffix: '](https://)', placeholder: '链接文字' } }
]
const blockToolbarItems = [
  { id: 'ul', label: '列表', linePrefix: '- ', title: '无序列表 Ctrl+Shift+8' },
  { id: 'ol', label: '编号', linePrefix: '1. ', title: '有序列表 Ctrl+Shift+7' },
  { id: 'quote', label: '引用', linePrefix: '> ', title: '引用 Ctrl+Shift+.' }
]

function bodyTextarea() {
  const inst = bodyInput.value as (InputInst & { $el?: HTMLElement }) | null
  return inst?.$el?.querySelector?.('textarea') ?? null
}

function caretPoint(textarea: HTMLTextAreaElement, index: number) {
  const host = textarea.closest('.guide-body-shell') as HTMLElement | null
  if (!host) return { top: 0, left: 0 }
  const cs = window.getComputedStyle(textarea)
  const mirror = document.createElement('div')
  const props = [
    'boxSizing', 'width', 'font', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight',
    'letterSpacing', 'textAlign', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'whiteSpace',
    'wordWrap', 'wordBreak'
  ] as const
  for (const prop of props) mirror.style[prop] = cs[prop]
  Object.assign(mirror.style, {
    position: 'absolute',
    visibility: 'hidden',
    overflow: 'hidden',
    whiteSpace: 'pre-wrap',
    width: `${textarea.clientWidth}px`,
    height: `${textarea.clientHeight}px`,
    left: '0',
    top: '0'
  })
  const mark = document.createElement('span')
  mark.textContent = textarea.value.slice(index, index + 1) || '.'
  mirror.append(document.createTextNode(textarea.value.slice(0, index)), mark)
  host.appendChild(mirror)
  mirror.scrollTop = textarea.scrollTop
  const hostBox = host.getBoundingClientRect()
  const textareaBox = textarea.getBoundingClientRect()
  const markBox = mark.getBoundingClientRect()
  // mirror 挂在 host 上且 top:0；textarea 可能被格式栏下推，需补上两者顶部差，
  // 否则第一行选中时光标坐标会落在格式栏位置，气泡与工具栏重叠。
  const point = {
    top: markBox.top - hostBox.top + (textareaBox.top - hostBox.top),
    left: markBox.left - hostBox.left + (textareaBox.left - hostBox.left)
  }
  mirror.remove()
  return point
}

function syncOverlays() {
  const el = bodyTextarea()
  if (!el) {
    bubble.value.show = false
    slash.value.show = false
    return
  }
  const start = el.selectionStart
  const end = el.selectionEnd
  activeMarks.value = activeInlineMarks(form.value.body, start)
  activeBlock.value = activeBlockKind(form.value.body, start)
  const token = slashTokenAt(form.value.body, start)
  if (token && start === end) {
    const items = filterSlashItems(token.query)
    const point = caretPoint(el, start)
    slash.value = {
      show: items.length > 0,
      top: point.top + 22,
      left: Math.max(8, point.left),
      items,
      index: Math.min(slash.value.index, Math.max(0, items.length - 1))
    }
    bubble.value.show = false
    return
  }
  slash.value.show = false
  if (start === end) {
    bubble.value.show = false
    return
  }
  const point = caretPoint(el, start)
  // 气泡默认浮在选区上方（CSS translateY(-100%)）。第一行上方是格式栏，
  // 空间不足时翻转到选区下方。格式栏高度实测会因窄视口换行而变高，动态测量。
  const bar = el.closest('.guide-body-shell')?.querySelector('.guide-format-bar') as HTMLElement | null
  const barHeight = bar?.getBoundingClientRect().height ?? 0
  const below = point.top - 8 - 38 < barHeight
  bubble.value = {
    show: true,
    top: below ? point.top + 26 : Math.max(barHeight + 4, point.top - 8),
    left: Math.max(12, point.left),
    below
  }
}

function applyResult(next: { body: string; cursor: number; cursorEnd?: number }) {
  form.value.body = next.body
  const from = next.cursor
  const to = next.cursorEnd ?? next.cursor
  void nextTick(() => {
    const textarea = bodyTextarea()
    textarea?.focus()
    textarea?.setSelectionRange(from, to)
    syncOverlays()
  })
}

function applyFormat(spec: { prefix?: string; suffix?: string; placeholder?: string; linePrefix?: string }) {
  const el = bodyTextarea()
  const start = el?.selectionStart ?? form.value.body.length
  const end = el?.selectionEnd ?? start
  const next = spec.linePrefix !== undefined
    ? toggleLinePrefix(form.value.body, start, end, spec.linePrefix)
    : insertMarkdown(form.value.body, start, end, {
        prefix: spec.prefix ?? '',
        suffix: spec.suffix,
        placeholder: spec.placeholder
      })
  applyResult(next)
}

function onHeadingSelect(key: string) {
  applyFormat({ linePrefix: key === 'h3' ? '### ' : key === 'h2' ? '## ' : '' })
}

function pickSlash(item: { id: string; linePrefix?: string; snippet?: string; cursor?: number }) {
  const el = bodyTextarea()
  const cursor = el?.selectionStart ?? 0
  const token = slashTokenAt(form.value.body, cursor)
  if (!token) return
  applyResult(applySlashItem(form.value.body, token, item))
  slash.value.show = false
}

function onBodyKeydown(event: KeyboardEvent) {
  const el = bodyTextarea()
  const start = el?.selectionStart ?? form.value.body.length
  const end = el?.selectionEnd ?? start
  if (slash.value.show && slash.value.items.length) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      slash.value.index = (slash.value.index + 1) % slash.value.items.length
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      slash.value.index = (slash.value.index - 1 + slash.value.items.length) % slash.value.items.length
      return
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      pickSlash(slash.value.items[slash.value.index])
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      slash.value.show = false
      return
    }
  }
  const action = resolveEditorAction(event)
  if (!action) return
  const next = applyEditorAction(form.value.body, start, end, action)
  if (!next) return
  event.preventDefault()
  applyResult(next)
}

watch(showModal, (open) => {
  if (!open) {
    bubble.value.show = false
    slash.value.show = false
  }
})

const visiblePages = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return pages.value
  return pages.value.filter(
    (page) =>
      page.title.toLowerCase().includes(q) ||
      page.slug.toLowerCase().includes(q) ||
      page.body?.toLowerCase().includes(q)
  )
})

const guideColumns: DataTableColumns<GuidePage> = [
  {
    title: '标题',
    key: 'title',
    ...colLayout('title'),
    render: (row) => renderTableLink(row.title || '(未命名)', () => openLocalContent(row, row.title || '(未命名)'))
  },
  {
    title: '别名',
    key: 'slug',
    ...colLayout('slug'),
    render: (row) =>
      h(NSpace, { size: 6, align: 'center' }, () => [
        isCommunityRulesSlug(row.slug) ? h(NTag, { size: 'small', type: 'warning' }, () => '规则') : null,
        cellText(row.slug)
      ])
  },
  { title: '排序', key: 'sortOrder', ...colLayout('sort'), sorter: (a, b) => compareNumber(a.sortOrder, b.sortOrder), render: (row) => cellText(row.sortOrder) },
  {
    title: '状态',
    key: 'status',
    ...colLayout('status'),
    render: (row) => renderStatusTag(row.status, COMMON_CONTENT_STATUS_META)
  },
  {
    title: '操作',
    key: 'actions',
    ...colLayout('action2'),
    render: (row) =>
      renderTableActionCell([
        renderEditAction(() => openEdit(row)),
        isCommunityRulesSlug(row.slug)
          ? null
          : renderDangerAction(() => confirmDelete(row), '删除')
      ])
  }
]
const { columns: displayColumns, handleSorterChange } = useTableSort<GuidePage>({
  columns: guideColumns
})

const tableScroll = tableScrollFromColumns(guideColumns)

async function load() {
  loading.value = true
  try {
    pages.value = await guidePageApi.list()
  } catch {
    message.error('指南暂时无法加载，请检查服务连接后重试')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editing.value = null
  editBaseline.value = null
  form.value = { title: '', slug: '', body: '', sortOrder: 0, status: 'PUBLISHED' }
  showModal.value = true
}

function openEdit(row: GuidePage) {
  editing.value = row
  form.value = { title: row.title, slug: row.slug, body: row.body, sortOrder: row.sortOrder, status: row.status }
  editBaseline.value = { title: row.title, body: row.body, status: row.status, sortOrder: row.sortOrder }
  showModal.value = true
}

function confirmDelete(row: GuidePage) {
  dialog.warning({
    title: '删除指南',
    content: `确定删除「${row.title}」？删除后不可恢复。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: () => removeGuide(row)
  })
}

async function removeGuide(row: GuidePage) {
  try {
    await guidePageApi.delete(row.id)
    message.success('已删除')
    if (editing.value?.id === row.id) {
      showModal.value = false
    }
    await load()
  } catch (err) {
    const text = err instanceof Error ? err.message : ''
    message.error(text.includes('不能删除') ? text : '删除失败，请稍后重试')
  }
}

function needsRulesUnpublishConfirm() {
  return (
    Boolean(editing.value) &&
    isCommunityRulesSlug(form.value.slug) &&
    editBaseline.value?.status === 'PUBLISHED' &&
    form.value.status !== 'PUBLISHED'
  )
}

async function save() {
  try { await formRef.value?.validate() } catch { return }
  if (needsRulesUnpublishConfirm()) {
    dialog.warning({
      title: '下线社区规则',
      content: '社区规则页将暂时不可用。确定继续保存？',
      positiveText: '继续保存',
      negativeText: '取消',
      onPositiveClick: () => persist()
    })
    return
  }
  await persist()
}

async function onImportMarkdown({
  file,
  onFinish,
  onError
}: {
  file: { file: File }
  onFinish: () => void
  onError: () => void
}) {
  try {
    const text = await readGuideMarkdownFile(file.file)
    if (form.value.body.trim() && !window.confirm('用上传的文件覆盖当前正文？')) {
      onFinish()
      return
    }
    form.value.body = text
    onFinish()
  } catch (err) {
    message.error(err instanceof Error ? err.message : '无法读取文件')
    onError()
  }
}

async function persist() {
  saving.value = true
  try {
    if (editing.value && editBaseline.value) {
      const patch = guideUpdatePatch(editBaseline.value, form.value)
      if (Object.keys(patch).length === 0) {
        message.success('保存成功')
        showModal.value = false
        return
      }
      await guidePageApi.update(editing.value.id, patch as never)
    } else {
      await guidePageApi.create({ ...form.value, sortOrder: String(form.value.sortOrder ?? 0) } as never)
    }
    message.success('保存成功')
    showModal.value = false
    await load()
  } catch (err) {
    const text = err instanceof Error ? err.message : ''
    message.error(text.includes('别名') ? text : '保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await load()
  const guideId = route.params.guideId as string | undefined
  const guide = pages.value.find(item => item.id === guideId)
  if (guide) openEdit(guide)
})
</script>

<style scoped>
.guides-page { display: flex; flex-direction: column; gap: 16px; }
.guide-count { color: var(--admin-ink-soft); font-size: 13px; white-space: nowrap; }
.guide-edit-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
  height: min(70vh, 680px);
  max-height: min(70vh, 680px);
  min-height: 0;
  overflow: hidden;
}
.guide-edit-layout__form {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
  min-height: 0;
  overflow: hidden;
}
.guide-edit-layout__form :deep(.n-form) {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.guide-edit-layout__form :deep(.n-form-item) {
  min-width: 0;
  max-width: 100%;
  width: 100%;
  margin-bottom: 0;
}
.guide-edit-layout__form :deep(.n-form-item-label) {
  white-space: nowrap;
}
.guide-edit-layout__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  flex: 0 0 auto;
  margin-bottom: 12px;
}
.guide-edit-layout__row:has(.guide-edit-layout__import) {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
}
.guide-edit-layout__import {
  display: flex;
  align-items: center;
  height: 34px;
}
.guide-edit-layout__form :deep(.guide-edit-layout__body) {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  margin-bottom: 0;
  display: flex;
  flex-direction: column;
  width: 100%;
  overflow: hidden;
}
.guide-edit-layout__form :deep(.guide-edit-layout__body.n-form-item) {
  display: flex;
  flex-direction: column;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: none;
}
.guide-edit-layout__form :deep(.guide-edit-layout__body .n-form-item-label) {
  display: none;
}
.guide-edit-layout__form :deep(.guide-edit-layout__body .n-form-item-blank) {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  width: 100%;
  overflow: hidden;
}
.guide-body-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
  height: 100%;
}
.guide-body-editor__input {
  flex: 1 1 auto;
  align-self: stretch;
  width: 100% !important;
  max-width: 100%;
  min-width: 0;
  min-height: 0;
  height: 100%;
}
.guide-body-editor__input :deep(.n-input-wrapper) {
  width: 100% !important;
  max-width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding-top: 8px;
  padding-bottom: 8px;
}
.guide-body-editor__input :deep(textarea) {
  width: 100% !important;
  max-width: 100%;
  height: 100% !important;
  min-height: 0 !important;
  box-sizing: border-box;
  resize: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.55;
}
.guide-format-bubble {
  position: absolute;
  z-index: 8;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  background: var(--n-color, #fff);
  box-shadow: 0 8px 24px rgb(32 32 40 / 12%);
  transform: translate(-12px, -100%);
}
.guide-format-bubble.is-below { transform: translate(-12px, 0); }
.guide-format-bubble__split {
  width: 1px;
  height: 16px;
  margin: 0 4px;
  background: var(--n-border-color);
}
.guide-format-bubble__btn {
  min-width: 28px;
  height: 28px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.guide-format-bubble__btn:hover { background: var(--n-color-embedded, rgb(0 0 0 / 6%)); }
.guide-format-bubble__btn.is-active { background: var(--n-color-embedded, rgb(0 0 0 / 10%)); color: var(--n-primary-color, #6f5bff); }
.guide-slash-menu {
  position: absolute;
  z-index: 9;
  width: 260px;
  max-height: 320px;
  overflow: auto;
  padding: 8px;
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
  background: var(--n-color, #fff);
  box-shadow: 0 12px 32px rgb(32 32 40 / 14%);
}
.guide-slash-menu__hint {
  margin: 0 8px 6px;
  color: var(--admin-ink-soft);
  font-size: 12px;
}
.guide-slash-menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.guide-slash-menu__item.is-active,
.guide-slash-menu__item:hover { background: var(--n-color-embedded, rgb(0 0 0 / 6%)); }
.guide-slash-menu__mark {
  display: inline-flex;
  min-width: 32px;
  justify-content: center;
  color: var(--admin-ink-soft);
  font-size: 12px;
}
.guide-edit-layout__preview {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
  min-height: 0;
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  background: var(--n-color);
  overflow: hidden;
}
.guide-edit-layout__preview-label {
  margin: 0;
  padding: 10px 14px 8px;
  font-size: 12px;
  color: var(--admin-ink-soft);
  border-bottom: 1px solid var(--n-border-color);
  flex: 0 0 auto;
}
.guide-edit-layout__preview-body {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 14px 16px;
  font-size: 14px;
  line-height: 1.65;
  word-break: break-word;
  overflow-wrap: anywhere;
}
.guide-edit-layout__preview-body :deep(h2),
.guide-edit-layout__preview-body :deep(h3) { font-weight: 600; line-height: 1.35; }
.guide-edit-layout__preview-body :deep(h2) { font-size: 1.2em; margin: 0.8em 0 0.4em; }
.guide-edit-layout__preview-body :deep(h3) { font-size: 1.05em; margin: 0.7em 0 0.35em; }
.guide-edit-layout__preview-body :deep(p),
.guide-edit-layout__preview-body :deep(pre) { margin: 0 0 0.75em; }
.guide-edit-layout__preview-body :deep(ul),
.guide-edit-layout__preview-body :deep(ol) {
  margin: 0 0 0.75em;
  padding-left: 1.5em;
}
.guide-edit-layout__preview-body :deep(li + li) { margin-top: 0.35em; }
.guide-edit-layout__preview-body :deep(blockquote) {
  margin: 0 0 0.75em;
  padding: 8px 12px;
  border-left: 3px solid var(--n-primary-color, #6f5bff);
  background: var(--n-color-embedded, rgba(0, 0, 0, 0.04));
  border-radius: 0 6px 6px 0;
  color: var(--admin-ink-soft);
}
.guide-edit-layout__preview-body :deep(blockquote p) { margin: 0 0 0.4em; }
.guide-edit-layout__preview-body :deep(blockquote p:last-child) { margin-bottom: 0; }
.guide-edit-layout__preview-body :deep(strong) { font-weight: 600; }
.guide-edit-layout__preview-body :deep(em) { font-style: italic; }
.guide-edit-layout__preview-body :deep(del) { color: var(--admin-ink-soft); }
.guide-edit-layout__preview-body :deep(hr) {
  margin: 1em 0;
  border: 0;
  border-top: 1px solid var(--n-border-color);
}
.guide-edit-layout__preview-body :deep(:not(pre) > code) {
  padding: 0 4px;
  border-radius: 4px;
  background: var(--n-code-color);
  font-size: 0.9em;
}
.guide-edit-layout__preview-body :deep(pre) {
  overflow-x: auto;
  padding: 8px;
  background: var(--n-code-color);
  border-radius: 6px;
}
.guide-edit-layout__preview-body :deep(img) { max-width: 100%; }
.guide-edit-layout__preview-body :deep(a) {
  pointer-events: none;
  color: inherit;
  text-decoration: underline;
}
.guide-edit-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}
.guide-format-bar {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 2px;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--n-border-color);
  border-bottom: 0;
  border-radius: 8px 8px 0 0;
  background: var(--n-color-embedded, rgba(0, 0, 0, 0.02));
}
.guide-format-bar__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 26px;
  padding: 0 5px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--admin-ink-soft);
  font: inherit;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.guide-format-bar__btn--label { padding: 0 8px; font-size: 12px; }
.guide-format-bar__btn:hover { background: var(--n-color-embedded, rgb(0 0 0 / 6%)); color: var(--color-text-primary); }
.guide-format-bar__btn.is-active { background: var(--n-color-embedded, rgb(0 0 0 / 10%)); color: var(--n-primary-color, #6f5bff); }
.guide-format-bar__caret { margin-left: 2px; font-size: 10px; opacity: 0.7; }
.guide-format-bar__sep {
  width: 1px;
  height: 15px;
  margin: 0 5px;
  background: var(--n-border-color);
}
.guide-format-bar__hint {
  margin-left: auto;
  padding-left: 10px;
  color: var(--admin-ink-faint, var(--admin-ink-soft));
  font-size: 11px;
  white-space: nowrap;
}
@media (max-width: 900px) {
  .guide-edit-layout {
    grid-template-columns: 1fr;
    height: auto;
    max-height: none;
    overflow: visible;
  }
  .guide-edit-layout__form { overflow: visible; }
  .guide-edit-layout__form :deep(.n-form),
  .guide-edit-layout__form :deep(.guide-edit-layout__body),
  .guide-edit-layout__form :deep(.guide-edit-layout__body .n-form-item-blank) {
    overflow: visible;
  }
  .guide-edit-layout__preview { min-height: 280px; max-height: 45vh; }
}
</style>

<style>
/* n-modal card is teleported; keep content clipped so body/preview cannot cover footer */
.guide-edit-modal.n-card {
  display: flex;
  flex-direction: column;
  max-height: min(92vh, 900px);
  overflow: hidden;
}
.guide-edit-modal .n-card__content {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.guide-edit-modal .n-card__footer {
  flex: 0 0 auto;
  position: relative;
  z-index: 1;
  display: flex;
  background: var(--n-color, #fff);
}
.guide-edit-modal .n-card__footer > * {
  width: 100%;
}
</style>
