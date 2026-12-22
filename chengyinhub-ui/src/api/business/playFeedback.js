import request from '@/utils/request'

// 完局问题反馈列表（只读）
export function listPlayFeedback(query) {
  return request({
    url: '/business/playFeedback/list',
    method: 'get',
    params: query
  })
}
