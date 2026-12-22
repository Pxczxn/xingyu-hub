<template>
  <div class="image-upload">
    <n-upload
      :custom-request="handleUpload"
      :max="1"
      list-type="image-card"
      v-model:file-list="fileList"
      @remove="handleRemove"
      accept="image/*"
    >
      上传图片
    </n-upload>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useMessage, type UploadCustomRequestOptions, type UploadFileInfo } from 'naive-ui'
import { fileApi } from '@/api/system'

const props = defineProps<{
  modelValue?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | undefined): void
}>()

const message = useMessage()

// 文件列表
const fileList = ref<UploadFileInfo[]>([])

// 监听 modelValue 变化，回显图片
watch(() => props.modelValue, (val) => {
  if (val && fileList.value.length === 0) {
    fileList.value = [{
      id: 'default',
      name: 'image',
      status: 'finished',
      url: val
    }]
  } else if (!val) {
    fileList.value = []
  }
}, { immediate: true })

// 统一走 request.ts（自动携带鉴权头并支持 XYC1 响应解密）
async function handleUpload(options: UploadCustomRequestOptions) {
  const { file, onFinish, onError } = options
  try {
    const result = await fileApi.uploadImage(file.file as File)
    const url = result.url || result.filePath
    if (url) {
      emit('update:modelValue', url)
      file.url = url
      file.status = 'finished'
      onFinish()
      return
    }
    throw new Error('上传响应缺少文件地址')
  } catch {
    message.error('图片上传失败')
    onError()
  }
}

// 移除图片
function handleRemove() {
  emit('update:modelValue', undefined)
  return true
}
</script>

<style scoped>
.image-upload {
  width: 100%;
}

.upload-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #999;
  font-size: 12px;
  gap: 4px;
}

:deep(.n-upload-file-list .n-upload-file.n-upload-file--image-card-type) {
  width: 100px;
  height: 100px;
}

:deep(.n-upload-trigger.n-upload-trigger--image-card) {
  width: 100px;
  height: 100px;
}
</style>
