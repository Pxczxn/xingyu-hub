<template>
  <n-data-table
    v-if="!isMobile"
    v-bind="$attrs"
    :columns="columns"
    :data="data"
    :loading="loading"
    :pagination="pagination"
    :remote="remote"
    :row-key="normalizedRowKey"
    :row-props="rowProps"
    @update:page="(p: number) => emit('update:page', p)"
    @update:page-size="(s: number) => emit('update:page-size', s)"
    @update:checked-row-keys="(keys: any) => emit('update:checked-row-keys', keys)"
    @update:sorter="(sorter: any) => emit('update:sorter', sorter)"
  />

  <div v-else class="mobile-rt">
    <n-spin :show="loading">
      <div v-if="data && data.length > 0" class="mobile-rt__list">
        <article
          v-for="(row, idx) in data"
          :key="resolveKey(row, idx)"
          class="mobile-rt__card"
          role="button"
          tabindex="0"
          @click="openDetail(row, idx)"
          @keydown.enter="openDetail(row, idx)"
        >
          <div class="mobile-rt__main">
            <div class="mobile-rt__primary">
              <CellRenderer v-if="primaryColumn" :column="primaryColumn" :row="row" :index="idx" />
              <span v-else>{{ resolveKey(row, idx) }}</span>
            </div>
            <div v-if="secondaryColumns.length" class="mobile-rt__meta">
              <span
                v-for="col in secondaryColumns"
                :key="colKey(col)"
                class="mobile-rt__meta-item"
              >
                <span class="mobile-rt__meta-label">{{ colTitle(col) }}：</span>
                <span class="mobile-rt__meta-val">
                  <CellRenderer :column="col" :row="row" :index="idx" />
                </span>
              </span>
            </div>
          </div>

          <div class="mobile-rt__side">
            <div v-if="statusColumn" class="mobile-rt__status">
              <CellRenderer :column="statusColumn" :row="row" :index="idx" />
            </div>
            <n-icon size="16" class="mobile-rt__chevron"><ChevronForwardOutline /></n-icon>
          </div>
        </article>
      </div>
      <n-empty v-else-if="!loading" description="暂无数据" size="small" />
    </n-spin>

    <div v-if="paginationObj && (paginationObj.itemCount ?? 0) > 0" class="mobile-rt__pagination">
      <n-pagination
        :page="paginationObj.page"
        :page-size="paginationObj.pageSize"
        :item-count="paginationObj.itemCount"
        :page-count="paginationObj.pageCount"
        :page-sizes="paginationObj.pageSizes"
        :page-slot="5"
        :show-size-picker="Boolean(paginationObj.showSizePicker)"
        @update:page="handleMobilePage"
        @update:page-size="handleMobilePageSize"
      />
    </div>

    <n-modal
      v-model:show="detailVisible"
      preset="card"
      :title="detailModalTitle"
      style="width: min(520px, 94vw)"
      :segmented="{ content: true, footer: 'soft' }"
    >
      <dl v-if="activeRow" class="mobile-rt__detail-list">
        <div
          v-for="col in detailColumns"
          :key="colKey(col)"
          class="mobile-rt__detail-row"
        >
          <dt>{{ colTitle(col) }}</dt>
          <dd>
            <CellRenderer :column="col" :row="activeRow" :index="activeIndex" />
          </dd>
        </div>
      </dl>

      <template v-if="activeRow && actionColumn" #footer>
        <div class="mobile-rt__detail-actions">
          <CellRenderer :column="actionColumn" :row="activeRow" :index="activeIndex" />
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, ref, type PropType } from 'vue'
import { ChevronForwardOutline } from '@vicons/ionicons5'
import { useIsMobile } from '@/composables/useIsMobile'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    columns: any[]
    data: any[]
    loading?: boolean
    pagination?: any
    remote?: boolean
    rowKey?: (row: any) => string | number | undefined
    rowProps?: (row: any, index: number) => Record<string, any>
  }>(),
  {
    loading: false,
    pagination: false,
    remote: false
  }
)

const emit = defineEmits<{
  (e: 'update:page', page: number): void
  (e: 'update:page-size', pageSize: number): void
  (e: 'update:checked-row-keys', keys: any[]): void
  (e: 'update:sorter', sorter: any): void
}>()

const isMobile = useIsMobile(768)
const detailVisible = ref(false)
const activeRow = ref<any>(null)
const activeIndex = ref(0)

const CellRenderer = defineComponent({
  name: 'MobileTableCellRenderer',
  props: {
    column: { type: Object as PropType<any>, required: true },
    row: { type: Object as PropType<any>, required: true },
    index: { type: Number, required: true }
  },
  setup(cellProps) {
    return () => {
      const { column, row, index } = cellProps
      if (typeof column.render === 'function') {
        return column.render(row, index)
      }
      const val = column.key != null ? row?.[column.key] : undefined
      return val === null || val === undefined || val === '' ? '—' : String(val)
    }
  }
})

function colKey(col: any): string {
  return String(col.key ?? col.title ?? '')
}

function colTitle(col: any): string {
  return typeof col.title === 'string' ? col.title : String(col.key ?? '')
}

function isActionCol(col: any): boolean {
  const key = String(col.key ?? '').toLowerCase()
  const title = typeof col.title === 'string' ? col.title : ''
  return key === 'actions' || key === 'action' || title === '操作'
}

function isStatusCol(col: any): boolean {
  const key = String(col.key ?? '').toLowerCase()
  const title = typeof col.title === 'string' ? col.title : ''
  return key === 'status' || title.includes('状态')
}

function isIdCol(col: any): boolean {
  const key = String(col.key ?? '').toLowerCase()
  const title = typeof col.title === 'string' ? col.title.toLowerCase() : ''
  return key === 'id' || title === 'id'
}

const dataColumns = computed(() =>
  (props.columns || []).filter((c) => c && !c.type && !isActionCol(c))
)

const actionColumn = computed(() =>
  (props.columns || []).find((c) => c && isActionCol(c)) || null
)

const statusColumn = computed(() =>
  dataColumns.value.find((c) => isStatusCol(c)) || null
)

const primaryColumn = computed(() => {
  const nonId = dataColumns.value.find((c) => !isIdCol(c) && c !== statusColumn.value)
  return nonId || dataColumns.value[0] || null
})

const secondaryColumns = computed(() =>
  dataColumns.value
    .filter((c) => c !== primaryColumn.value && c !== statusColumn.value && !isIdCol(c))
    .slice(0, 2)
)

const detailColumns = computed(() => dataColumns.value)

const paginationObj = computed(() =>
  props.pagination && typeof props.pagination === 'object' ? props.pagination : null
)

const detailModalTitle = computed(() => {
  if (!activeRow.value || !primaryColumn.value) return '记录详情'
  const raw = primaryColumn.value.key != null ? activeRow.value[primaryColumn.value.key] : ''
  if (typeof raw === 'string' && raw.trim()) {
    return raw.length > 24 ? `${raw.slice(0, 24)}…` : raw
  }
  return '记录详情'
})

const normalizedRowKey = computed(() =>
  props.rowKey ? (row: any) => props.rowKey!(row) ?? '' : undefined
)

function resolveKey(row: any, idx: number): string | number {
  if (typeof props.rowKey === 'function') {
    const k = props.rowKey(row)
    if (k !== undefined && k !== null) return k
  }
  return row?.id ?? idx
}

function openDetail(row: any, idx: number) {
  activeRow.value = row
  activeIndex.value = idx
  detailVisible.value = true
}

function handleMobilePage(page: number) {
  if (typeof paginationObj.value?.onUpdatePage === 'function') {
    paginationObj.value.onUpdatePage(page)
  }
  if (typeof paginationObj.value?.onChange === 'function') {
    paginationObj.value.onChange(page)
  }
  emit('update:page', page)
}

function handleMobilePageSize(pageSize: number) {
  if (typeof paginationObj.value?.onUpdatePageSize === 'function') {
    paginationObj.value.onUpdatePageSize(pageSize)
  }
  if (typeof paginationObj.value?.onUpdatePageSize !== 'function' && typeof paginationObj.value?.onPageSizeChange === 'function') {
    paginationObj.value.onPageSizeChange(pageSize)
  }
  emit('update:page-size', pageSize)
}
</script>

<style scoped lang="scss">
.mobile-rt {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mobile-rt__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mobile-rt__card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--xingyu-border);
  border-radius: 10px;
  background: var(--admin-surface-raised);
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;

  &:active {
    border-color: var(--xingyu-violet);
    background: var(--admin-surface-muted);
  }
}

.mobile-rt__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mobile-rt__primary {
  font-size: 14px;
  font-weight: 600;
  color: var(--xingyu-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-rt__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
  color: var(--xingyu-muted);
}

.mobile-rt__meta-item {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
}

.mobile-rt__meta-label {
  flex-shrink: 0;
  opacity: 0.8;
}

.mobile-rt__meta-val {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-rt__side {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.mobile-rt__chevron {
  color: var(--xingyu-muted);
  opacity: 0.7;
}

.mobile-rt__pagination {
  display: flex;
  justify-content: center;
  padding-top: 6px;

  :deep(.n-pagination) {
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
}

.mobile-rt__detail-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
}

.mobile-rt__detail-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 10px;
  align-items: baseline;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--xingyu-border);
  font-size: 13px;

  &:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }

  dt {
    color: var(--xingyu-muted);
    font-size: 12px;
    font-weight: 500;
  }

  dd {
    margin: 0;
    color: var(--xingyu-text);
    word-break: break-word;
    min-width: 0;
  }
}

.mobile-rt__detail-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;

  :deep(.n-space) {
    flex-wrap: wrap !important;
    justify-content: flex-end;
  }
}
</style>
