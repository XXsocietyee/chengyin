import request from '@/utils/request'

// AI 生成日志列表
export function listAiLog(query) {
  return request({
    url: '/business/ailog/list',
    method: 'get',
    params: query
  })
}

// AI 生成日志详情
export function getAiLog(id) {
  return request({
    url: '/business/ailog/' + id,
    method: 'get'
  })
}

// 按 traceId 下钻组题候选快照(可能为 null)
export function getAiLogSnapshot(traceId) {
  return request({
    url: '/business/ailog/snapshot/' + traceId,
    method: 'get'
  })
}

export function aiUsageAvailable() {
  return process.env.NODE_ENV === 'development' && ['8099', '8132'].includes(process.env.VUE_APP_STUDIO_TEST_PORT)
    && process.env.VUE_APP_BASE_API === '/dev-api' && location.hostname === '127.0.0.1'
}

// Keep audit identifiers out of URLs and the generic repeat-submit body cache.
export async function readAiUsage({ scope, id, day }) {
  if (!aiUsageAvailable()) throw new Error('仅在指定测试环境开放')
  const result = await request({
    url: '/business/ailog/usage', method: 'post', data: { scope, id, day },
    headers: { repeatSubmit: false }
  })
  if (!result || result.code !== 200 || !result.data) throw new Error('缺少用量结果')
  return result.data
}
