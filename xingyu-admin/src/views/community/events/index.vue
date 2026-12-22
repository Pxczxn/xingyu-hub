<template>
  <div class="event-review-page">
    <header class="review-page-head">
      <div><h1>活动</h1><p>审核社区提交的活动，确保内容合规。</p></div>
      <n-space><n-badge :value="pendingCount"><n-button quaternary @click="statusFilter = 'PENDING'">待办</n-button></n-badge><n-button @click="showManage = true">活动列表</n-button><n-button type="primary" @click="openCreate">新建活动</n-button></n-space>
    </header>

    <div class="review-workspace">
      <section class="review-queue">
        <nav><button :class="{ active: statusFilter === 'PENDING' }" @click="statusFilter = 'PENDING'">待审核 <b>{{ pendingCount }}</b></button><button :class="{ active: statusFilter === 'ACTIVE' }" @click="statusFilter = 'ACTIVE'">已通过</button><button :class="{ active: statusFilter === 'ARCHIVED' }" @click="statusFilter = 'ARCHIVED'">已驳回</button><button :class="{ active: statusFilter === 'ALL' }" @click="statusFilter = 'ALL'">全部</button></nav>
        <div class="queue-sort">最新提交⌄</div>
        <div class="queue-list" :class="{ loading }">
          <button v-for="(event,index) in displayEvents" :key="event.id" :class="{ selected:selectedEvent?.id===event.id }" @click="selectEvent(event)">
            <img loading="lazy" decoding="async" :src="EVENT_COVERS[index % EVENT_COVERS.length]" alt="" />
            <span><b>{{ event.title }}</b><small>活动状态：{{ event.status }}</small><small>活动时间：{{ formatRange(event) }}</small><small>投稿：{{ event.submissionOpen ? '开放中' : '暂未开放' }}</small></span>
            <em>{{ event.status }}</em><i class="low">{{ event.submissionOpen ? '可投稿' : '已关闭' }}</i>
          </button>
          <div v-if="!loading && displayEvents.length === 0" class="submission-empty">当前分类暂无活动</div>
        </div>
        <footer>共 {{ displayEvents.length }} 条</footer>
      </section>

      <section v-if="selectedEvent" class="review-detail">
        <header><h2>活动详情</h2><span>状态：{{ selectedEvent.status }}</span></header>
        <div class="detail-summary"><img :src="`${assetBase}images/admin-community-stewardship.png`" alt="活动封面" /><dl><dt>活动标题</dt><dd>{{ selectedEvent.title }}</dd><dt>活动别名</dt><dd>{{ selectedEvent.slug }}</dd><dt>活动时间</dt><dd>{{ formatRange(selectedEvent) }}</dd><dt>投稿状态</dt><dd>{{ selectedEvent.submissionOpen ? '开放投稿' : '暂未开放投稿' }}</dd><dt>活动状态</dt><dd><n-tag :type="selectedEvent.status === 'ACTIVE' ? 'success' : 'warning'" size="small">{{ selectedEvent.status }}</n-tag></dd></dl></div>
        <div class="detail-tabs"><strong>活动说明</strong></div>
        <div class="detail-body"><article><h3>活动介绍</h3><p>{{ selectedEvent.body || '该活动暂未填写说明。' }}</p><h3>活动设置</h3><ul><li>活动状态：{{ selectedEvent.status }}</li><li>投稿状态：{{ selectedEvent.submissionOpen ? '开放投稿' : '暂未开放投稿' }}</li></ul></article><aside><h3>活动资源</h3><p>封面图</p><img class="poster" :src="`${assetBase}images/admin-review-governance.png`" alt="活动封面示意" /><p>当前活动接口未提供活动资源列表。</p><n-button block @click="openSubmissions(selectedEvent)">查看投稿</n-button></aside></div>
        <footer><n-button size="large" type="error" ghost :disabled="reviewing || selectedEvent.status === 'ARCHIVED'" @click="reviewEvent('ARCHIVED')">{{ selectedEvent.status === 'ARCHIVED' ? '⊗ 已拒绝' : '⊗ 拒绝通过' }}</n-button><n-button size="large" type="primary" :loading="reviewing" :disabled="selectedEvent.status === 'ACTIVE'" @click="reviewEvent('ACTIVE')">{{ selectedEvent.status === 'ACTIVE' ? '✓ 已审核通过' : '✓ 审核通过' }}</n-button></footer>
      </section>
    </div>

    <n-modal v-model:show="showManage" preset="card" title="活动列表管理" style="width:780px"><n-data-table v-bind="eventTableProps" :columns="columns" :data="events" :loading="loading" :row-key="(row: CommunityEvent) => row.id" /></n-modal>
    <n-modal v-model:show="showModal" preset="card" :title="editing?'编辑活动':'新建活动'" style="width:640px"><n-form ref="eventFormRef" :model="form" :rules="eventRules" label-placement="left" label-width="90"><n-form-item label="标题" path="title"><n-input v-model:value="form.title" /></n-form-item><n-form-item label="别名" path="slug"><n-input v-model:value="form.slug" :disabled="!!editing" /></n-form-item><n-form-item label="正文"><n-input v-model:value="form.body" type="textarea" :rows="6" /></n-form-item><n-form-item label="开放投稿"><n-switch v-model:value="form.submissionOpen" /></n-form-item><n-form-item label="开始时间" path="startsAt"><n-date-picker :value="tsOf(form.startsAt)" type="datetime" :actions="['clear','now','confirm']" clearable placeholder="默认创建即开始" style="width:100%" @update:value="(v:number|null)=>{form.startsAt=isoOf(v)}" /></n-form-item><n-form-item label="结束时间" path="endsAt"><n-date-picker :value="tsOf(form.endsAt)" type="datetime" :actions="['clear','now','confirm']" clearable placeholder="留空表示不自动结束" style="width:100%" @update:value="(v:number|null)=>{form.endsAt=isoOf(v)}" /></n-form-item></n-form><template #footer><n-space justify="end"><n-button @click="showModal=false">取消</n-button><n-button type="primary" :loading="saving" @click="save">保存</n-button></n-space></template></n-modal>
    <n-drawer v-model:show="showSubmissions" :width="720" placement="right"><n-drawer-content :title="`投稿审核 · ${reviewingEvent?.title??''}`" closable><p class="submission-count">待审核 {{ submittedCount }}</p><n-data-table v-if="submissions.length || submissionsLoading" v-bind="submissionTableProps" :columns="submissionColumns" :data="submissions" :loading="submissionsLoading" :row-key="(row: EventSubmission) => row.id" /><div v-else class="submission-empty">当前活动暂无投稿</div></n-drawer-content></n-drawer>
    <n-modal v-model:show="showSubmissionReview" preset="card" title="审核投稿" style="width:420px"><p>确认{{ submissionReviewTarget?.decision === 'REJECTED' ? '拒绝' : '通过' }}这条投稿？</p><template #footer><n-space justify="end"><n-button @click="showSubmissionReview = false">取消</n-button><n-button type="primary" :loading="submissionReviewing" @click="submitSubmissionReview">确认</n-button></n-space></template></n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, h, onMounted, ref, watch } from 'vue'
import { NButton, NTag, useMessage, type DataTableColumns, type FormInst, type FormRules } from 'naive-ui'
import { eventApi, type CommunityEvent, type EventSubmission } from '@/api/events'
import { eventUpdatePatch } from './event-edit-patch.logic.mjs'
import {
  beginSubmissionReview,
  canReviewEventSubmission,
  commitSubmissionReview,
  eventSubmissionReviewActions,
  eventSubmissionStatusLabel,
  submissionReviewFailureMessage,
  submissionReviewSuccessMessage
} from './event-submission-review.logic.mjs'
import { colLayout, tableModalProps, tableScrollSum } from '@/utils/table-layout'
import { renderEditAction, renderEllipsisText, renderTableActionButton, renderTableActionCell } from '@/utils/table-cells'

// 管理端已提交的品牌插图；不再依赖被 gitignore 的 prototype-assets，
// 否则 CI 的干净 checkout 在 vite build 时会因找不到文件而失败。
const assetBase = import.meta.env.BASE_URL
const EVENT_COVERS = [
  `${assetBase}images/admin-community-members.png`,
  `${assetBase}images/admin-community-stewardship.png`,
  `${assetBase}images/admin-review-governance.png`,
  `${assetBase}images/admin-monitor-observatory.png`
]

const message=useMessage();const loading=ref(false);const saving=ref(false);const reviewing=ref(false);const events=ref<CommunityEvent[]>([]);const selectedEvent=ref<CommunityEvent|null>(null);const showManage=ref(false);const showModal=ref(false);const editing=ref<CommunityEvent|null>(null);const showSubmissions=ref(false);const reviewingEvent=ref<CommunityEvent|null>(null);const submissions=ref<EventSubmission[]>([]);const submissionsLoading=ref(false);const showSubmissionReview=ref(false);const submissionReviewing=ref(false);const submissionReviewTarget=ref<{id:string;decision:'ACCEPTED'|'REJECTED'}|null>(null);const form=ref({title:'',slug:'',body:'',status:'ACTIVE',submissionOpen:true,startsAt:null as string|null,endsAt:null as string|null});const editBaseline=ref<{title:string;body:string;status:string;submissionOpen:boolean;startsAt:string|null;endsAt:string|null}|null>(null);const eventFormRef=ref<FormInst|null>(null);
const eventRules:FormRules={title:[{required:true,message:'请输入活动标题',trigger:['input','blur']}],slug:[{required:true,message:'请输入活动别名',trigger:['input','blur']},{pattern:/^[a-z0-9]+(?:-[a-z0-9]+)*$/,message:'仅支持小写字母、数字和连字符',trigger:['input','blur']}]}
const statusFilter=ref<'ALL'|'PENDING'|'ACTIVE'|'ARCHIVED'>('ALL')
const pendingCount=computed(()=>events.value.filter(x=>x.status!=='ACTIVE'&&x.status!=='ARCHIVED').length)
const submittedCount=computed(()=>submissions.value.filter(row=>canReviewEventSubmission(row.status)).length)
const displayEvents=computed(()=>statusFilter.value==='ALL'?events.value:statusFilter.value==='PENDING'?events.value.filter(x=>x.status!=='ACTIVE'&&x.status!=='ARCHIVED'):events.value.filter(x=>x.status===statusFilter.value))
const eventTableProps = tableModalProps(tableScrollSum(['title', 'status', 'action3']))
const submissionTableProps = tableModalProps(tableScrollSum(['name', 'title', 'status', 'action2']))
const columns: DataTableColumns<CommunityEvent> = [
  { title: '活动标题', key: 'title', ...colLayout('title'), render: row => renderEllipsisText(row.title) },
  {
    title: '状态',
    key: 'status',
    ...colLayout('status'),
    render: row => h(NTag, { size: 'small', type: row.status === 'ACTIVE' ? 'success' : 'warning' }, () => row.status)
  },
  {
    title: '操作',
    key: 'actions',
    ...colLayout('action3'),
    render: row =>
      renderTableActionCell([
        renderTableActionButton('审核', () => { selectedEvent.value = row; showManage.value = false }),
        renderEditAction(() => openEdit(row)),
        renderTableActionButton('投稿', () => openSubmissions(row), { type: 'primary' })
      ])
  }
]
const submissionColumns: DataTableColumns<EventSubmission> = [
  { title: '作者', key: 'authorDisplayName', ...colLayout('name'), render: row => renderEllipsisText(row.authorDisplayName) },
  { title: '内容', key: 'objectTitle', ...colLayout('title'), render: row => renderEllipsisText(row.objectTitle) },
  { title: '状态', key: 'status', ...colLayout('status'), render: row => renderEllipsisText(eventSubmissionStatusLabel(row.status)) },
  {
    title: '操作',
    key: 'actions',
    ...colLayout('action2'),
    render: row => {
      const actions = eventSubmissionReviewActions(row.status)
      if (actions.length === 0) return renderEllipsisText(eventSubmissionStatusLabel(row.status))
      return renderTableActionCell([
        renderTableActionButton('通过', () => openSubmissionReview(row.id, 'ACCEPTED'), { type: 'primary' }),
        renderTableActionButton('拒绝', () => openSubmissionReview(row.id, 'REJECTED'), { type: 'error' })
      ])
    }
  }
]
function formatRange(event:CommunityEvent){return [event.startsAt,event.endsAt].filter(Boolean).join(' – ') || '暂未设置'}
async function load(keepId?:string){loading.value=true;try{const targetId=keepId??selectedEvent.value?.id;events.value=await eventApi.list();selectedEvent.value=(targetId?displayEvents.value.find(e=>e.id===targetId):null)||displayEvents.value[0]||null}catch{events.value=[];selectedEvent.value=null;message.error('活动列表暂时无法加载，请检查服务连接后重试')}finally{loading.value=false}}
watch(displayEvents,(list)=>{if(!selectedEvent.value||!list.some(e=>e.id===selectedEvent.value?.id)){selectedEvent.value=list[0]||null}})
function selectEvent(event:CommunityEvent){selectedEvent.value=event}
function openCreate(){editing.value=null;editBaseline.value=null;form.value={title:'',slug:'',body:'',status:'ACTIVE',submissionOpen:true,startsAt:null,endsAt:null};showModal.value=true}
function openEdit(event:CommunityEvent){editing.value=event;form.value={title:event.title,slug:event.slug,body:event.body||'',status:event.status,submissionOpen:event.submissionOpen,startsAt:event.startsAt??null,endsAt:event.endsAt??null};editBaseline.value={title:event.title,body:event.body||'',status:event.status,submissionOpen:event.submissionOpen,startsAt:event.startsAt??null,endsAt:event.endsAt??null};showManage.value=false;showModal.value=true}
/** Trims an ISO instant to the `yyyy-MM-ddTHH:mm:ssZ` shape the picker round-trips. */
// 必须返回 null 而不是 ''：n-date-picker 对 formatted-value 的 '' 会走
// format('') 并抛 RangeError: Invalid time value，导致整个 Modal setup 失败、弹窗打不开。
function tsOf(value?:string|null):number|null{if(!value)return null;const t=new Date(value).getTime();return Number.isNaN(t)?null:t}
// DatePicker 的 @update:value 给的是时间戳；回写 ISO 秒精度 UTC 串给后端。
function isoOf(ts:number|null):string|null{if(ts===null||ts===undefined)return null;return new Date(ts).toISOString().slice(0,19)+'Z'}
async function save(){try{await eventFormRef.value?.validate()}catch{return}
  if(form.value.startsAt&&form.value.endsAt&&form.value.endsAt<=form.value.startsAt){message.error('结束时间必须晚于开始时间');return}
  saving.value=true;try{
    if(editing.value&&editBaseline.value){
      const patch=eventUpdatePatch(editBaseline.value,form.value)
      if(Object.keys(patch).length===0){message.success('保存成功');showModal.value=false;return}
      await eventApi.update(editing.value.id,patch as Partial<CommunityEvent> & { endsAt?: string | null })
    }else{
      const {startsAt,endsAt,...rest}=form.value
      const payload:Record<string,unknown>={...rest}
      if(startsAt)payload.startsAt=startsAt
      if(endsAt)payload.endsAt=endsAt
      await eventApi.create(payload)
    }
    message.success('保存成功');showModal.value=false;await load()}catch{message.error('保存失败')}finally{saving.value=false}}
async function reviewEvent(status:'ACTIVE'|'ARCHIVED'){if(!selectedEvent.value||selectedEvent.value.status===status)return;const targetId=selectedEvent.value.id;reviewing.value=true;try{const updated=await eventApi.update(targetId,{status});selectedEvent.value=updated;message.success(status==='ACTIVE'?'审核通过':'已拒绝');await load(targetId)}catch{message.error('审核操作失败')}finally{reviewing.value=false}}
async function openSubmissions(row:CommunityEvent){reviewingEvent.value=row;showSubmissions.value=true;submissionsLoading.value=true;try{submissions.value=await eventApi.listSubmissions(row.id)}catch{message.error('加载投稿失败')}finally{submissionsLoading.value=false}}
function currentSubmission(id:string){return submissions.value.find(row=>row.id===id)}
function openSubmissionReview(id:string,decision:'ACCEPTED'|'REJECTED'){const row=currentSubmission(id);if(!beginSubmissionReview(row?.status))return;submissionReviewTarget.value={id,decision};showSubmissionReview.value=true}
async function submitSubmissionReview(){const target=submissionReviewTarget.value;if(!target)return;const row=currentSubmission(target.id);if(!commitSubmissionReview(row?.status)){showSubmissionReview.value=false;submissionReviewTarget.value=null;return}submissionReviewing.value=true;try{await eventApi.reviewSubmission(target.id,target.decision);message.success(submissionReviewSuccessMessage[target.decision]);showSubmissionReview.value=false;submissionReviewTarget.value=null;if(reviewingEvent.value)submissions.value=await eventApi.listSubmissions(reviewingEvent.value.id)}catch{message.error(submissionReviewFailureMessage)}finally{submissionReviewing.value=false}}
onMounted(load)
</script>

<style scoped>
.event-review-page{min-height:calc(100vh - 108px);display:flex;flex-direction:column;color:#172033}.review-page-head{min-height:72px;display:flex;align-items:center;justify-content:space-between;padding:0 16px}.review-page-head>div{display:flex;align-items:center;gap:18px}.review-page-head h1{font-size:26px;margin:0}.review-page-head p{margin:0;color:#667085}.review-workspace{flex:1;min-height:0;display:grid;grid-template-columns:505px 1fr;gap:12px}.review-queue,.review-detail{background:#fff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden}.review-queue{display:flex;min-height:640px;flex-direction:column}.review-queue>nav{height:56px;display:flex;border-bottom:1px solid #e4e7ec}.review-queue>nav button{flex:1;border:0;background:#fff;font-size:15px}.review-queue>nav button.active{color:#f26722;border-bottom:2px solid #f26722}.review-queue>nav b{background:#fff0e7;border-radius:12px;padding:2px 7px}.queue-sort{padding:12px 18px}.queue-list{flex:1;overflow:auto;padding:0 8px}.queue-list>button{position:relative;width:100%;display:grid;grid-template-columns:152px 1fr;gap:16px;text-align:left;border:0;border-bottom:1px solid #eaecf0;background:#fff;padding:12px}.queue-list>button.selected{border:1px solid #ff7a2d;border-radius:8px}.queue-list img{width:152px;height:116px;object-fit:cover;border-radius:5px}.queue-list button:first-child img{height:136px}.queue-list span{display:flex;flex-direction:column;gap:7px}.queue-list span>b{font-size:16px}.queue-list small{color:#667085}.queue-list em,.queue-list i{position:absolute;right:14px;font-style:normal;padding:3px 8px;border-radius:5px}.queue-list em{top:14px;background:#fff1de;color:#e76d1d}.queue-list i{bottom:14px}.queue-list i.medium{background:#fff0f0;color:#f04438}.queue-list i.low{background:#eaf7ed;color:#2f9e55}.review-queue>footer{height:48px;padding:14px 18px}.review-detail{display:flex;min-height:640px;flex-direction:column}.review-detail>header{display:flex;justify-content:space-between;padding:18px 22px;border-bottom:1px solid #e4e7ec}.review-detail h2{font-size:20px;margin:0}.review-detail>header span{color:#98a2b3}.detail-summary{display:grid;grid-template-columns:275px 1fr;gap:26px;padding:22px}.detail-summary>img{width:275px;height:235px;object-fit:cover;border-radius:6px}.detail-summary dl{display:grid;grid-template-columns:90px 1fr;gap:14px 18px;margin:0}.detail-summary dt{font-weight:600}.detail-summary dd{margin:0;color:#667085}.detail-tabs{display:flex;border-block:1px solid #e4e7ec}.detail-tabs button{padding:16px 24px;border:0;background:#fff}.detail-tabs button.active{color:#f26722;border-bottom:2px solid #f26722}.detail-body{flex:1;min-height:0;display:grid;grid-template-columns:1.3fr 1fr}.detail-body>article,.detail-body>aside{padding:22px;border-right:1px solid #e4e7ec}.detail-body h3{margin:0 0 14px}.detail-body p,.detail-body li{line-height:1.8;color:#667085}.detail-body .poster{width:151px;height:80px;object-fit:cover}.detail-body aside>div{display:flex;gap:12px;margin:10px 0 18px}.detail-body aside>div img{width:98px;height:105px;object-fit:cover}.review-detail>footer{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;padding:20px;border-top:1px solid #e4e7ec}.review-detail>footer .n-button:last-child{background:#f26700}.submission-actions{display:flex;gap:8px}.submission-empty{display:grid;min-height:280px;place-items:center;color:#8893a5;font-size:14px}.submission-count{margin:0 0 12px;color:#667085}@media(max-width:1200px){.review-workspace{grid-template-columns:420px 1fr}.detail-summary{grid-template-columns:200px 1fr}.detail-summary>img{width:200px}}@media(max-width:900px){.review-workspace{grid-template-columns:1fr}.review-page-head{align-items:flex-start;flex-direction:column;gap:12px;padding-block:14px}.review-queue,.review-detail{min-height:auto}.review-page-head p{display:none}}
.detail-tabs{padding:16px 24px;color:#f26722}
.review-detail>footer{grid-template-columns:1fr 1fr}
@media(max-width:640px){.queue-list>button{grid-template-columns:1fr;gap:10px}.queue-list img,.queue-list button:first-child img{width:100%;height:160px}.queue-list em,.queue-list i{position:static;align-self:flex-start}.detail-summary{grid-template-columns:1fr;gap:14px;padding:14px}.detail-summary>img{width:100%;height:180px}.detail-summary dl{grid-template-columns:76px 1fr;gap:10px 12px}.detail-body{grid-template-columns:1fr}.detail-body>article,.detail-body>aside{padding:14px;border-right:0;border-bottom:1px solid #e4e7ec}.review-detail>footer{grid-template-columns:1fr;gap:10px;padding:14px}}
</style>
