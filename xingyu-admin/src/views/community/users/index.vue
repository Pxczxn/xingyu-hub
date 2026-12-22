<template>
  <main class="community-users-page">
    <section class="users-workspace" aria-label="社区用户">
      <header class="users-heading">
        <div>
          <p class="users-kicker">社区空间 / 社区用户</p>
          <h1>社区用户</h1>
        </div>
        <n-button secondary size="small" :loading="loading" @click="load">刷新数据</n-button>
      </header>

      <n-card :bordered="false" class="users-panel page-list-card">
        <div class="users-filters" :class="{ 'users-filters--mobile': isMobile }" role="search">
          <n-input v-model:value="searchForm.keyword" clearable placeholder="搜索用户名 / 用户 ID / 简介" @keyup.enter="searchNow" @clear="searchNow" />
          <template v-if="!isMobile">
            <n-select v-model:value="role" :options="roleOptions" clearable placeholder="身份：全部" />
            <n-select v-model:value="status" :options="statusOptions" clearable placeholder="状态：全部" />
            <n-button tertiary @click="resetFilters">重置</n-button>
          </template>
          <n-button v-else secondary class="users-filter-trigger" @click="filterModalOpen = true">
            筛选
            <n-badge v-if="activeFilterCount > 0" :value="activeFilterCount" :offset="[6, -2]" />
          </n-button>
        </div>

        <n-modal
          v-if="isMobile"
          v-model:show="filterModalOpen"
          preset="card"
          title="筛选社区用户"
          style="width: min(400px, 92vw)"
        >
          <div class="mobile-filter-form">
            <label class="mobile-filter-field">
              <span>身份</span>
              <n-select v-model:value="role" :options="roleOptions" clearable placeholder="全部身份" />
            </label>
            <label class="mobile-filter-field">
              <span>账号状态</span>
              <n-select v-model:value="status" :options="statusOptions" clearable placeholder="全部状态" />
            </label>
          </div>
          <template #footer>
            <div class="mobile-filter-footer">
              <n-button tertiary @click="resetFilters">重置筛选</n-button>
              <n-button type="primary" @click="filterModalOpen = false">完成</n-button>
            </div>
          </template>
        </n-modal>

        <section class="user-metrics" aria-label="用户数据概览">
          <article v-for="item in summary" :key="item.label" class="metric-card" :class="'metric-card--' + item.tone">
            <span class="metric-label">{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
            <span class="metric-note">{{ item.note }}</span>
            <i class="metric-orbit" aria-hidden="true"></i>
          </article>
        </section>

        <div class="page-list-body">
          <div class="list-caption">
            <span>共 <strong>{{ pagination.itemCount }}</strong> 位用户</span>
          </div>

          <div v-if="!isMobile" class="page-list-table-region users-desktop-table">
            <!-- remote：服务端分页。必须显式开启，否则 naive-ui 会按本地 data 推导 pageCount（每页仅 1 页，无法翻页）。
                 列表排序唯一来源为服务端 created_at DESC, id DESC，故列上不挂 sorter，避免出现“表头像全局排序、实际只排序当前页”的伪语义。 -->
            <n-data-table
              v-bind="communityUsersTableProps"
              class="community-users-table"
              :columns="userColumns"
              :data="items"
              :loading="loading"
              :remote="true"
              :pagination="pagination"
              :row-key="(row: CommunityUserItem) => row.id"
              :row-props="rowProps"
            />
          </div>

          <!-- 移动端卡片列表（<=768px）：避免宽表格与固定操作列互相挤压，且按需挂载节省 DOM -->
          <div v-else class="users-mobile-list">
            <n-spin :show="loading">
              <div v-if="items.length" class="user-card-stack">
                <article
                  v-for="row in items"
                  :key="row.id"
                  class="user-mobile-card"
                  :class="{ 'user-mobile-card--active': activeUserId === row.id }"
                >
                  <div class="user-mobile-card__head">
                    <div class="user-mobile-card__identity" @click="openUser(row)">
                      <n-avatar round :size="36" class="user-avatar">{{ avatarLabel(row) }}</n-avatar>
                      <div class="user-mobile-card__title">
                        <button type="button" class="user-mobile-card__name" @click.stop="openUser(row)">
                          {{ userLabel(row) }}
                        </button>
                        <div class="user-mobile-card__id">
                          <span>ID: {{ shortUserId(row.id) }}</span>
                          <n-button size="tiny" quaternary class="user-id-copy" title="复制用户 ID" @click.stop="copyId(row.id)">
                            <template #icon><n-icon :size="13"><CopyOutline /></n-icon></template>
                          </n-button>
                        </div>
                      </div>
                    </div>
                    <n-tag
                      size="small"
                      round
                      :bordered="false"
                      :type="statusMetaOf(row.status).type"
                    >
                      {{ statusMetaOf(row.status).label }}
                    </n-tag>
                  </div>

                  <dl class="user-mobile-card__meta">
                    <div>
                      <dt>身份</dt>
                      <dd>{{ cellText(formatCommunityUserRole(row.role)) }}</dd>
                    </div>
                    <div>
                      <dt>加入时间</dt>
                      <dd>{{ formatDateTime(row.createdAt) }}</dd>
                    </div>
                    <div class="user-mobile-card__email-row">
                      <dt>邮箱</dt>
                      <dd>
                        <span class="user-mobile-card__email">{{ row.email || '—' }}</span>
                        <n-tag
                          size="small"
                          :type="row.emailVerified ? 'success' : 'default'"
                          :bordered="false"
                        >
                          {{ row.emailVerified ? '已验证' : '未验证' }}
                        </n-tag>
                      </dd>
                    </div>
                  </dl>

                  <div class="user-mobile-card__actions">
                    <template v-if="row.status === 'PENDING_REVIEW'">
                      <n-button size="small" type="primary" @click="approve(row.id)">通过</n-button>
                      <n-button size="small" secondary @click="reject(row.id)">拒绝</n-button>
                    </template>
                    <template v-else>
                      <n-button size="small" secondary @click="openUser(row)">查看详情</n-button>
                      <n-button size="small" tertiary @click="confirmResetPassword(row)">重置密码</n-button>
                    </template>
                  </div>
                </article>
              </div>
              <n-empty v-else-if="!loading" description="暂无匹配用户" />
            </n-spin>

            <div v-if="pagination.itemCount > 0" class="users-mobile-pagination">
              <n-pagination
                :page="pagination.page"
                :page-size="pagination.pageSize"
                :item-count="pagination.itemCount"
                :page-sizes="pagination.pageSizes"
                :page-slot="5"
                show-size-picker
                @update:page="pagination.onUpdatePage"
                @update:page-size="pagination.onUpdatePageSize"
              />
            </div>
          </div>
        </div>
      </n-card>
    </section>

    <AuthorDetailDrawer v-model:show="showAuthor" :author="selectedAuthor" />
  </main>
</template>

<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useIsMobile } from '@/composables/useIsMobile'
import { useRoute } from 'vue-router'
import { NAvatar, NButton, NDropdown, NIcon, NTag, useDialog, useMessage, type DataTableColumns } from 'naive-ui'
import { CopyOutline } from '@vicons/ionicons5'
import { communityUsersApi, type CommunityUserItem, type CommunityUserStatistics } from '@/api/community-users'
import AuthorDetailDrawer from '@/components/community/AuthorDetailDrawer.vue'
import { useAuthorDetailDrawer } from '@/composables/useCommunityDrawers'
import { COMMUNITY_USER_STATUS_META, COMMUNITY_USER_ROLE_FILTER_OPTIONS, formatAuthorLabel, formatCommunityUserRole, resolveStatusLabel } from '@/utils/community-display'
import { renderDateTime, renderEllipsisText, renderStatusTag, renderMoreAction, renderTableActionButton, renderTableActionCell, renderTableLink } from '@/utils/table-cells'
import { cellText, colLayout, formatDateTime, tableListFlexProps, tableScrollFromColumns } from '@/utils/table-layout'

const message = useMessage()
const dialog = useDialog()
const route = useRoute()
const loading = ref(false)
const isMobile = useIsMobile(768)
const filterModalOpen = ref(false)
const items = ref<CommunityUserItem[]>([])
const stats = ref<CommunityUserStatistics | null>(null)
const searchForm = reactive({ keyword: '' })
const status = ref<string | null>(null)
const role = ref<string | null>(null)
const activeFilterCount = computed(() => (role.value ? 1 : 0) + (status.value ? 1 : 0))
const { showAuthor, selectedAuthor, openAuthor } = useAuthorDetailDrawer()
const activeUserId = computed(() => (showAuthor.value ? (selectedAuthor.value as { authorId?: string } | null)?.authorId : undefined))

const statusOptions = [
  { label: '待审核', value: 'PENDING_REVIEW' },
  { label: '正常', value: 'ACTIVE' },
  { label: '审核拒绝', value: 'REJECTED' },
  { label: '已停用', value: 'SUSPENDED' }
]
const roleOptions = [...COMMUNITY_USER_ROLE_FILTER_OPTIONS]
const summary = computed(() => [
  { label: '用户总数', value: stats.value?.totalUsers ?? 0, note: '社区全局', tone: 'amber' },
  { label: '待审核', value: stats.value?.pendingReview ?? 0, note: '需要处理', tone: 'blue' },
  { label: '正常账号', value: stats.value?.active ?? 0, note: '可正常访问', tone: 'green' },
  { label: '需要关注', value: stats.value?.attention ?? 0, note: '已拒绝或停用', tone: 'violet' }
])

// 远程分页：total 来自后端，page/pageSize 双向驱动列表请求
const pagination = reactive({
  page: 1,
  pageSize: 10,
  showSizePicker: true,
  pageSizes: [10, 20, 50],
  itemCount: 0,
  pageSlot: 7,
  onUpdatePage(page: number) {
    pagination.page = page
    void load()
  },
  onUpdatePageSize(size: number) {
    pagination.pageSize = size
    pagination.page = 1
    void load()
  }
})

function userLabel(row: CommunityUserItem) { return formatAuthorLabel(row.displayName, row.username, row.username || row.email || '未设置用户名') }
function avatarLabel(row: CommunityUserItem) { return (row.displayName || row.username || row.email || '?').slice(0, 1).toUpperCase() }
function shortUserId(id: string) { return id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id }
function statusMetaOf(value?: string) { return resolveStatusLabel(value, COMMUNITY_USER_STATUS_META) }
function openUser(row: CommunityUserItem) {
  openAuthor({
    authorId: row.id,
    authorDisplayName: row.displayName,
    authorUsername: row.username,
    authorEmail: row.email,
    status: row.status,
    role: row.role,
    phone: row.phone,
    emailVerified: row.emailVerified,
    phoneVerified: row.phoneVerified,
    createdAt: row.createdAt
  })
}
function resetFilters() {
  searchForm.keyword = ''
  status.value = null
  role.value = null
}
function rowProps(row: CommunityUserItem) {
  return {
    class: activeUserId.value === row.id ? 'community-users-table__row--active' : ''
  }
}

function renderUserId(row: CommunityUserItem) {
  const id = row.id
  const short = id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id
  return h('span', { class: 'user-id', title: `用户 ID：${id}` }, [
    'ID: ' + short,
    h(
      NButton,
      {
        size: 'tiny',
        quaternary: true,
        class: 'user-id-copy',
        title: '复制用户 ID',
        onClick: (e: MouseEvent) => {
          e.stopPropagation()
          copyId(id)
        }
      },
      { icon: () => h(NIcon, { size: 13 }, { default: () => h(CopyOutline) }) })
  ])
}

function copyId(id: string) {
  if (!navigator.clipboard?.writeText) {
    message.warning('当前环境不支持自动复制，请手动选择复制')
    return
  }
  navigator.clipboard.writeText(id).then(
    () => message.success('用户 ID 已复制'),
    () => message.error('复制失败，请手动选择复制')
  )
}

function renderMoreMenu(row: CommunityUserItem, options: Array<{ label: string; key: string }>) {
  if (!options.length) return null
  return h(
    NDropdown,
    {
      trigger: 'click',
      options,
      onSelect: (key: string) => handleMore(key, row)
    },
    {
      default: () =>
        renderMoreAction()
    }
  )
}

function handleMore(key: string, row: CommunityUserItem) {
  if (key === 'reject') void reject(row.id)
  else if (key === 'reset') void confirmResetPassword(row)
  else if (key === 'detail') openUser(row)
}

const renderUserActions = (row: CommunityUserItem) => {
  const moreOptions: Array<{ label: string; key: string }> = []
  if (row.status === 'PENDING_REVIEW') {
    moreOptions.push({ label: '拒绝', key: 'reject' })
    return renderTableActionCell([
      renderTableActionButton('通过', () => approve(row.id), { type: 'primary' }),
      renderMoreMenu(row, moreOptions)
    ])
  }
  moreOptions.push({ label: '重置密码', key: 'reset' })
  return renderTableActionCell([
    renderTableActionButton('查看详情', () => openUser(row)),
    renderMoreMenu(row, moreOptions)
  ])
}

const userColumns: DataTableColumns<CommunityUserItem> = [
  {
    title: '用户',
    key: 'username',
    ...colLayout('author'),
    render: row => h('div', { class: 'user-cell' }, [
      h(NAvatar, { round: true, size: 34, class: 'user-avatar' }, { default: () => avatarLabel(row) }),
      h('div', { class: 'user-copy' }, [
        renderTableLink(userLabel(row), () => openUser(row)),
        renderUserId(row)
      ])
    ])
  },
  { title: '身份', key: 'role', ...colLayout('role'), render: row => cellText(formatCommunityUserRole(row.role)) },
  { title: '加入时间', key: 'createdAt', ...colLayout('datetime'), render: row => renderDateTime(row.createdAt) },
  { title: '账号状态', key: 'status', ...colLayout('accountStatus'), render: row => renderStatusTag(row.status, COMMUNITY_USER_STATUS_META) },
  {
    title: '邮箱',
    key: 'email',
    ...colLayout('email'),
    render: row => h('div', { class: 'email-cell' }, [
      renderEllipsisText(row.email),
      row.emailVerified
        ? h(NTag, { size: 'small', type: 'success', bordered: false, class: 'verify-badge' }, { default: () => '已验证' })
        : h(NTag, { size: 'small', type: 'default', bordered: false, class: 'verify-badge' }, { default: () => '未验证' })
    ])
  },
  { title: '操作', key: 'actions', ...colLayout('action2'), render: renderUserActions }
]

const communityUsersTableProps = tableListFlexProps(tableScrollFromColumns(userColumns))

// 请求序号：快速搜索/筛选时的异步竞态保护，旧请求结果不得覆盖后发的新请求
let requestSeq = 0

async function load(): Promise<void> {
  const seq = ++requestSeq
  loading.value = true
  const keyword = searchForm.keyword.trim()
  const buildQuery = () => ({
    page: pagination.page,
    pageSize: pagination.pageSize,
    status: status.value || undefined,
    keyword: keyword || undefined,
    role: role.value || undefined
  })
  try {
    let data = await communityUsersApi.list(buildQuery())
    if (seq !== requestSeq) return
    pagination.itemCount = data.total
    // 审核等操作后当前页可能变空：回退上一页并「等待」重取完成后才算结束，
    // 这样外层审核流程 await load() 返回时列表已回退到位，loading 全程保持 true，不会出现空白页或提前收尾。
    while (data.list.length === 0 && pagination.page > 1) {
      pagination.page -= 1
      data = await communityUsersApi.list(buildQuery())
      if (seq !== requestSeq) return
      pagination.itemCount = data.total
    }
    items.value = data.list
  } catch {
    if (seq !== requestSeq) return
    message.error('社区用户暂时无法加载，请检查服务连接后重试')
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

async function loadStatistics() {
  try {
    stats.value = await communityUsersApi.statistics()
  } catch {
    // 统计失败不影响列表展示
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
/**
 * 回车只负责"立即执行待发的那一次请求"：pending 定时器存在则马上执行并清空，
 * 不存在说明 watch 的防抖已经加载过，直接忽略，避免回车多发一次请求。
 */
function searchNow() {
  if (!searchTimer) return
  clearTimeout(searchTimer)
  searchTimer = undefined
  void load()
}

watch(
  () => [searchForm.keyword, status.value, role.value] as const,
  ([keyword], [previousKeyword]) => {
    if (searchTimer) clearTimeout(searchTimer)
    pagination.page = 1
    const delay = keyword === previousKeyword ? 0 : 150
    searchTimer = setTimeout(() => { searchTimer = undefined; void load() }, delay)
  }
)
async function approve(userId: string) {
  try {
    await communityUsersApi.approve(userId)
    message.success('已通过该用户的社区审核')
    await Promise.all([load(), loadStatistics()])
  } catch { message.error('审核操作未完成，请稍后重试') }
}
async function reject(userId: string) {
  try {
    await communityUsersApi.reject(userId)
    message.success('已拒绝该用户的注册申请')
    await Promise.all([load(), loadStatistics()])
  } catch { message.error('审核操作未完成，请稍后重试') }
}
function confirmResetPassword(row: CommunityUserItem) {
  if (!row.email?.trim()) {
    message.warning('该用户未绑定邮箱，无法发送临时密码')
    return
  }
  const dialogInst = dialog.warning({
    title: '重置密码',
    content: `确定向用户「${userLabel(row)}」的邮箱 ${row.email} 发送临时密码吗？临时密码 5 分钟内有效，用户登录后需立即修改密码。`,
    positiveText: '发送',
    negativeText: '取消',
    maskClosable: false,
    onPositiveClick: async () => {
      dialogInst.loading = true
      dialogInst.positiveText = '正在发送'
      dialogInst.negativeButtonProps = { disabled: true }
      dialogInst.closable = false
      try {
        const result = await communityUsersApi.resetPassword(row.id)
        // 重置密码不改变状态分布，无需刷新统计
        const email = result.recipientEmail || row.email
        const tempPassword = result.tempPassword
        const passwordHint = tempPassword
          ? `临时密码：${tempPassword}（5 分钟内有效）`
          : '请重新发起重置以获取临时密码。'
        if (result.mailPending === true) {
          const reason = result.mailError ? `原因：${result.mailError}。` : ''
          message.warning(`密码已重置，但邮件未成功投递。${reason}${passwordHint}`, { duration: 12000 })
        } else {
          message.success(
            `已向 ${email} 提交发送临时密码，请提醒用户查收收件箱与垃圾邮件。${passwordHint}`,
            { duration: 12000 }
          )
        }
        return true
      } catch {
        dialogInst.loading = false
        dialogInst.positiveText = '发送'
        dialogInst.negativeButtonProps = { disabled: false }
        dialogInst.closable = true
        return false
      }
    }
  })
}
/**
 * deep link：/community/users/:userId 必须能打开不在当前分页内的用户。
 * 服务端分页后该用户可能不在当前 items 里，故按 ID 直接拉详情，不依赖 list 结果；
 * 列表内点击用户仍复用已有 row（openUser(row)），不会产生多余请求。
 */
async function openUserFromRoute() {
  const userId = route.params.userId
  if (typeof userId !== 'string' || !userId) return
  try {
    const detail = await communityUsersApi.detail(userId, { silent: true })
    openUser(detail)
  } catch {
    message.error('用户详情加载失败，请确认该用户是否存在')
  }
}

onMounted(async () => {
  await Promise.all([load(), loadStatistics(), openUserFromRoute()])
})

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

// /community/users 与 /community/users/:userId 复用同一组件，路由切换时实例不一定重建，
// 故除 onMounted 外还需监听 userId，保证从列表跳转到详情链接也能打开抽屉。
watch(() => route.params.userId, () => { void openUserFromRoute() })
</script>

<style scoped lang="scss">
.community-users-page { display: flex; height: 100%; min-height: 0; flex-direction: column; padding: 18px; overflow: hidden; background: var(--admin-canvas); }
.users-workspace { display: flex; flex: 1; min-width: 0; min-height: 0; flex-direction: column; gap: 14px; }
.users-heading { display: flex; align-items: end; justify-content: space-between; padding: 2px 2px 0; }
.users-kicker { margin: 0 0 3px; color: #8a7259; font-size: 12px; letter-spacing: .06em; }
.users-heading h1 { margin: 0; color: var(--xingyu-text); font-size: 25px; line-height: 1.15; }
.users-panel { display: flex; min-height: 0; flex: 1; flex-direction: column; background: var(--admin-surface-raised); }
.users-panel :deep(.n-card__content) { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: 16px; padding-top: 14px; overflow: hidden; }
.users-filters { display: grid; grid-template-columns: minmax(220px, 1.5fr) repeat(2, minmax(125px, .72fr)) auto; gap: 10px; padding-bottom: 16px; border-bottom: 1px solid var(--xingyu-border); flex-shrink: 0; }
.users-filters--mobile { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
.users-filter-trigger { flex-shrink: 0; }
.mobile-filter-form { display: flex; flex-direction: column; gap: 14px; }
.mobile-filter-field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--xingyu-muted); }
.mobile-filter-footer { display: flex; justify-content: flex-end; gap: 8px; }
.user-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; flex-shrink: 0; }
.metric-card { position: relative; display: flex; min-height: 100px; flex-direction: column; justify-content: center; gap: 3px; overflow: hidden; padding: 17px 18px; border: 1px solid var(--xingyu-border); border-radius: 12px; background: var(--admin-surface-raised); }
.metric-label, .metric-note { position: relative; z-index: 1; color: var(--xingyu-muted); font-size: 12px; }
.metric-card strong { position: relative; z-index: 1; color: var(--xingyu-text); font-size: 24px; letter-spacing: -.03em; line-height: 1.15; }
.metric-note { color: var(--xingyu-muted); }
.metric-orbit { position: absolute; right: -10px; bottom: -22px; width: 74px; height: 74px; border: 12px solid currentColor; border-radius: 50%; opacity: .12; }
.metric-card--amber { color: #f09a28; } .metric-card--blue { color: #4a8eff; } .metric-card--green { color: #35b973; } .metric-card--violet { color: #736af0; }
.list-caption { display: flex; align-items: center; color: var(--xingyu-muted); font-size: 13px; flex-shrink: 0; }
.list-caption strong { color: var(--xingyu-text); font-size: 15px; }
.user-card-stack { display: flex; flex-direction: column; gap: 10px; }
.user-mobile-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--xingyu-border);
  border-radius: 12px;
  background: var(--admin-surface-raised);
  transition: border-color .18s ease, background-color .18s ease;
}
.user-mobile-card--active { border-color: #e7c28e; background: var(--admin-surface-muted); }
.user-mobile-card__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.user-mobile-card__identity { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; cursor: pointer; }
.user-mobile-card__title { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.user-mobile-card__name {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--xingyu-text);
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.user-mobile-card__id { display: inline-flex; align-items: center; gap: 2px; color: var(--xingyu-muted); font-size: 11px; }
.user-mobile-card__meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--admin-surface-muted);
  font-size: 12px;
}
.user-mobile-card__meta > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.user-mobile-card__meta dt { color: var(--xingyu-muted); font-size: 11px; }
.user-mobile-card__meta dd { margin: 0; color: var(--xingyu-text); font-weight: 500; min-width: 0; }
.user-mobile-card__email-row { grid-column: 1 / -1; }
.user-mobile-card__email-row dd { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.user-mobile-card__email { overflow-wrap: anywhere; }
.user-mobile-card__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--xingyu-border);
}
.users-mobile-pagination {
  display: flex;
  justify-content: center;
  padding-top: 12px;

  :deep(.n-pagination) {
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
}
:deep(.community-users-table .community-users-table__row--active .n-data-table-td) { background: #fff9ef !important; }
:deep(.user-cell) { display: flex; align-items: center; gap: 10px; min-width: 0; }
:deep(.user-copy) { display: grid; min-width: 0; gap: 1px; }
:deep(.user-copy .community-table-link) { margin: -3px -6px; width: calc(100% + 12px); }
:deep(.user-id) { display: inline-flex; align-items: center; gap: 4px; color: #98a1b0; font-size: 11px; line-height: 1.35; }
:deep(.user-id-copy) { opacity: .5; }
:deep(.user-id-copy:hover) { opacity: 1; }
:deep(.email-cell) { display: flex; align-items: center; gap: 6px; min-width: 0; }
:deep(.email-cell .n-ellipsis) { min-width: 0; }
:deep(.verify-badge) { margin-left: 2px; flex-shrink: 0; }
:deep(.user-avatar) { color: #fff; background: linear-gradient(145deg, #566d9f, #283d66); flex-shrink: 0; }
@media (max-width: 1180px) { .users-filters { grid-template-columns: minmax(190px, 1fr) repeat(2, minmax(120px, .7fr)) auto; } }
@media (max-width: 800px) {
  .community-users-page { height: auto; min-height: 100%; overflow: visible; padding: 12px; }
  .users-panel :deep(.n-card__content) { overflow: visible; gap: 12px; }
  .users-filters:not(.users-filters--mobile) { grid-template-columns: repeat(2, minmax(0, 1fr)); padding-bottom: 12px; }
  .users-filters:not(.users-filters--mobile) > :first-child { grid-column: 1 / -1; }
  .users-filters--mobile { padding-bottom: 12px; }
  .users-filters .n-button { justify-self: start; }
  .user-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .metric-card { min-height: 76px; padding: 12px 14px; }
  .metric-card strong { font-size: 20px; }
  .metric-orbit { width: 54px; height: 54px; border-width: 9px; right: -8px; bottom: -16px; }
}
@media (max-width: 768px) {
  .users-heading h1 { font-size: 22px; }
}
@media (max-width: 480px) {
  .user-mobile-card__actions :deep(.n-button) { min-height: 34px; flex: 1; }
}
</style>
