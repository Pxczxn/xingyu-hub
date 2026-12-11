import request from '@/utils/request'
import { asApiList } from '@/utils/api-data'

export interface ReactivationRequestItem {
  id: string
  userId: string
  email?: string | null
  username?: string | null
  displayName?: string | null
  userStatus?: string | null
  requestStatus: string
  deactivatedAt?: string | null
  createdAt?: string | null
  resolvedAt?: string | null
}

export const deactivationApi = {
  listRequests(status?: string): Promise<ReactivationRequestItem[]> {
    return request({
      url: '/community/deactivation/requests',
      method: 'get',
      params: status ? { status } : undefined
    }).then(asApiList<ReactivationRequestItem>)
  },
  approve(requestId: string): Promise<void> {
    return request({ url: `/community/deactivation/requests/${requestId}/approve`, method: 'post' })
  },
  reject(requestId: string): Promise<void> {
    return request({ url: `/community/deactivation/requests/${requestId}/reject`, method: 'post' })
  }
}
