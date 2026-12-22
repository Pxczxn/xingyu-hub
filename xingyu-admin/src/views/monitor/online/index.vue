<template>
  <div class="system-workspace page-container">
    <header class="admin-page-heading">
      <div><p class="admin-page-heading__kicker">ACTIVE SESSIONS</p><h1>在线用户</h1><span class="admin-page-heading__description">查看当前有效会话并处理异常登录。</span></div>
      <div class="admin-page-heading__actions"><span class="monitor-count">{{ tableData.length }} 个会话</span><n-button secondary :loading="loading" @click="loadData">刷新</n-button></div>
    </header>
    <n-card class="page-layout page-list-card">
      <div class="page-list-body">
      <AdminResponsiveTable v-bind="tableListProps(tableScroll)" :flex-height="true" :columns="columns" :data="tableData" :loading="loading" :row-key="(row: OnlineUser) => row.tokenId" />
      </div>
    </n-card>
  </div>
</template>

<script setup lang="ts">
import { ref, h, onMounted } from 'vue'
import { NButton, NTag, useMessage, useDialog, type DataTableColumns } from 'naive-ui'
import { onlineApi, type OnlineUser } from '@/api/monitor'
import { useUserStore } from '@/stores/user'
import { colLayout, tableScrollFromColumns, tableListProps } from '@/utils/table-layout'
import { renderDateTime, renderDangerAction, renderTableActionCell } from '@/utils/table-cells'

const message = useMessage()
const dialog = useDialog()
const userStore = useUserStore()
const hasPermission = (permission: string) => userStore.hasPermission(permission)

const tableData = ref<OnlineUser[]>([])
const loading = ref(false)

const columns: DataTableColumns<OnlineUser> = [
  { title: '序号', key: 'index', ...colLayout('number'), render: (_row, index) => index + 1 },
  { title: '会话编号', key: 'tokenId', ...colLayout('uuid') },
  { title: '登录名称', key: 'loginName', ...colLayout('name') },
  { title: '主机', key: 'ipaddr', ...colLayout('phone') },
  { title: '登录地点', key: 'loginLocation', ...colLayout('name') },
  { title: '浏览器', key: 'browser', ...colLayout('description') },
  { title: '操作系统', key: 'os', ...colLayout('description') },
  { title: '会话状态', key: 'status', ...colLayout('status'), render(row) {
    return h(NTag, { type: row.status === 1 ? 'success' : 'default', size: 'small' }, { default: () => row.status === 1 ? '在线' : '离线' })
  }},
  { title: '登录时间', key: 'loginTime', ...colLayout('datetime'), render: row => renderDateTime(row.loginTime) },
  { title: '最后访问时间', key: 'lastAccessTime', ...colLayout('datetime'), render: row => renderDateTime(row.lastAccessTime) },
  { title: '操作', key: 'actions', ...colLayout('action1'), render(row) {
    return hasPermission('monitor:online:forceLogout')
      ? renderTableActionCell([renderDangerAction(() => handleForceLogout(row), '强退')])
      : '-'
  }}
]
const tableScroll = tableScrollFromColumns(columns)


async function loadData() {
  loading.value = true
  try { tableData.value = await onlineApi.list() }
  finally { loading.value = false }
}

function handleForceLogout(row: OnlineUser) {
  dialog.warning({
    title: '提示', content: '确定要强制下线该用户吗？', positiveText: '确定', negativeText: '取消',
    onPositiveClick: async () => {
      const tokenValue = row.tokenValue || row.tokenId
      const isSelf = !!userStore.token && tokenValue === userStore.token
      await onlineApi.forceLogout(tokenValue)
      message.success('操作成功')
      if (isSelf) {
        await userStore.logout()
        return
      }
      loadData()
    }
  })
}

onMounted(() => loadData())
</script>
