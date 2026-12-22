import request from '@/utils/request'

// 客服工单列表
export function listSupportTicket(query) {
  return request({
    url: '/business/supportTicket/list',
    method: 'get',
    params: query
  })
}

// 改处理状态：0 待处理 / 1 处理中 / 2 已关闭
export function updateSupportTicketStatus(id, status) {
  return request({
    url: '/business/supportTicket/status',
    method: 'put',
    data: { id, status }
  })
}
