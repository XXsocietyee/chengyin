import request from '@/utils/request'

const paths = {
  'submission-review': ['queue', 'detail', 'decide'],
  'publisher-review': ['queue', 'audit', 'decide', 'revoke'],
  'public-review': ['queue', 'audit', 'detail', 'decide', 'revoke'],
  'release-review': ['queue', 'decide'],
  'season-review': ['queue', 'decide'],
  'signal-review': ['queue', 'decide'],
  'site-binding': ['queue', 'detail', 'photo', 'review'],
  'crew-phrases': ['queue', 'decide'],
  trial: ['status', 'register', 'review', 'seal']
}

const pending = new Set()

export function studioId() {
  return window.crypto.randomUUID()
}

async function studioRequest(path, method, data) {
  const [area, action] = String(path).split('/')
  if (process.env.NODE_ENV !== 'development' || !['8099', '8132'].includes(process.env.VUE_APP_STUDIO_TEST_PORT)
      || process.env.VUE_APP_BASE_API !== '/dev-api' || location.hostname !== '127.0.0.1'
      || path !== area + '/' + action || !Object.prototype.hasOwnProperty.call(paths, area)
      || !paths[area].includes(action) || (method === 'get') !== ['queue', 'detail', 'audit', 'status'].includes(action)) {
    throw new Error('工作室审核仅在指定测试环境开放')
  }
  const writing = method === 'post'
  if (writing && pending.has(path)) throw new Error('本次操作尚未返回')
  if (writing) pending.add(path)
  try {
    // The generic repeat-submit recorder persists full bodies. Never cache trial evidence or reviews.
    const config = writing ? { data, headers: { repeatSubmit: false } } : { params: data }
    const response = await request({ url: '/business/studio/' + path, method, ...config })
    if (!response || response.code !== 200 || response.data == null) throw new Error('缺少有效回执，请重新核对')
    return response.data
  } finally {
    if (writing) pending.delete(path)
  }
}

export const studioRead = (path, query = {}) => studioRequest(path, 'get', query)
export const studioWrite = (path, data) => studioRequest(path, 'post', data)
