<template>
  <main class="deactivation-page">
    <header class="page-heading">
      <div>
        <p class="kicker">审核与治理</p>
        <h1>恢复队列</h1>
        <p>
          处理停用超过 36 小时后的解禁申请。停用验证码等邮件正文在
          <router-link class="config-link" to="/system/config?tab=email">基础与安全 · 邮件配置</router-link>
          中单独设置。
        </p>
      </div>
      <n-button secondary size="small" :loading="loading" @click="loadRequests">刷新</n-button>
    </header>

    <n-alert type="info" :bordered="false" class="block-alert">
      待审核 {{ pendingCount }} 条
    </n-alert>
    <n-alert v-if="error" type="error" :show-icon="true" class="block-alert">
      {{ error }}
      <n-button text type="primary" @click="loadRequests">重试</n-button>
    </n-alert>
    <section v-if="items.length || loading" class="request-list" :aria-busy="loading">
      <article v-for="item in items" :key="item.id" class="request-row">
        <div class="avatar">{{ label(item).slice(0, 1).toUpperCase() }}</div>
        <div class="copy">
          <h2>{{ label(item) }}</h2>
          <p>{{ item.email || '未绑定邮箱' }}　·　{{ item.username || item.userId }}</p>
          <small>申请于 {{ formatTime(item.createdAt) }}　·　停用时间 {{ formatTime(item.deactivatedAt) }}</small>
        </div>
        <n-tag size="small" :type="item.requestStatus === 'PENDING' ? 'warning' : 'default'">
          {{ statusLabel(item.requestStatus) }}
        </n-tag>
        <div class="actions">
          <n-button
            size="small"
            type="primary"
            :disabled="item.requestStatus !== 'PENDING'"
            :loading="actingId === item.id && acting === 'approve'"
            @click="decide(item, 'approve')"
          >
            通过解禁
          </n-button>
          <n-button
            size="small"
            type="error"
            ghost
            :disabled="item.requestStatus !== 'PENDING'"
            :loading="actingId === item.id && acting === 'reject'"
            @click="decide(item, 'reject')"
          >
            拒绝
          </n-button>
        </div>
      </article>
    </section>
    <EmptyState
      v-else-if="!error"
      title="暂无恢复申请"
      description="用户停用超过 36 小时后只能在这里申请解禁。"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NAlert, NButton, NTag, useDialog, useMessage } from 'naive-ui'
import { deactivationApi, type ReactivationRequestItem } from '@/api/deactivation'
import EmptyState from '@/components/EmptyState.vue'
import { renderDateTime } from '@/utils/table-cells'

const message = useMessage()
const dialog = useDialog()
const loading = ref(false)
const error = ref('')
const items = ref<ReactivationRequestItem[]>([])
const actingId = ref<string | null>(null)
const acting = ref<'approve' | 'reject' | null>(null)

const pendingCount = computed(() => items.value.filter((item) => item.requestStatus === 'PENDING').length)

function label(item: ReactivationRequestItem) {
  return item.displayName || item.username || item.email || item.userId
}
function statusLabel(status: string) {
  if (status === 'PENDING') return '待审核'
  if (status === 'APPROVED') return '已通过'
  if (status === 'REJECTED') return '已拒绝'
  return status
}
function formatTime(value?: string | null) {
  if (!value) return '—'
  // `renderDateTime` 返回 VNode（或字符串/数组）；只取纯文本子节点，其它一律回退原值。
  const node = renderDateTime(value) as { children?: unknown } | string | null | undefined
  if (typeof node === 'string') return node
  const children = node?.children
  return typeof children === 'string' ? children : value
}

async function loadRequests() {
  loading.value = true
  try {
    error.value = ''
    items.value = await deactivationApi.listRequests()
  } catch {
    error.value = '加载恢复申请失败'
    items.value = []
  } finally {
    loading.value = false
  }
}

function decide(item: ReactivationRequestItem, action: 'approve' | 'reject') {
  dialog.warning({
    title: action === 'approve' ? '通过解禁？' : '拒绝申请？',
    content: action === 'approve' ? `将恢复 ${label(item)} 的账号。` : `拒绝后账号仍保持停用。`,
    positiveText: action === 'approve' ? '通过' : '拒绝',
    negativeText: '取消',
    onPositiveClick: async () => {
      actingId.value = item.id
      acting.value = action
      try {
        if (action === 'approve') await deactivationApi.approve(item.id)
        else await deactivationApi.reject(item.id)
        message.success(action === 'approve' ? '已解禁' : '已拒绝')
        await loadRequests()
      } catch {
        message.error('操作失败，请稍后重试')
      } finally {
        actingId.value = null
        acting.value = null
      }
    }
  })
}

onMounted(() => {
  void loadRequests()
})
</script>

<style scoped lang="scss">
.deactivation-page {
  min-height: 100%;
  padding: 20px 24px 40px;
  background: #fbfaf7;
  color: #202e45;
}
.page-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 12px;
}
.kicker {
  margin: 0;
  color: #8a93a3;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.page-heading h1 {
  margin: 4px 0 0;
  font-size: 26px;
}
.page-heading p {
  margin: 6px 0 0;
  color: #768297;
  font-size: 13px;
}
.config-link {
  color: #3558a0;
  text-decoration: none;
}
.config-link:hover {
  text-decoration: underline;
}
.block-alert {
  margin: 8px 0 16px;
}
.request-list {
  display: grid;
  gap: 0;
  overflow: hidden;
  border: 1px solid #ede8e1;
  border-radius: 10px;
  background: rgb(255 255 255 / 0.9);
}
.request-row {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid #f0ece5;
}
.request-row:last-child {
  border-bottom: 0;
}
.avatar {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 9px;
  background: linear-gradient(145deg, #15264a, #344a7b);
  color: #fff;
  font-weight: 700;
}
.copy h2 {
  margin: 0 0 4px;
  font-size: 14px;
}
.copy p,
.copy small {
  margin: 0;
  color: #7d8799;
  font-size: 12px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 640px) {
  .deactivation-page {
    padding: 14px 12px 28px;
  }
  .page-heading {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  .request-row {
    grid-template-columns: 48px minmax(0, 1fr);
    align-items: start;
  }
  .actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
