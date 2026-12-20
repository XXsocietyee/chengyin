'use strict'
// 系统 tab 的「举报进度」:取 GET /api/v1/community/notifications 里的举报进度通知。
// 来源:CommunityTrustServiceImpl.enqueueReportProgress → COMMUNITY_NOTIFICATION outbox → community_notification,
//   notification_type=SYSTEM_GOVERNANCE,payload_json 含 reportId / action(REPORT_*)/ publicStage / publicNote。
// 同类型里还有帖子审核结果(无 reportId),这里只取举报进度;同一举报只留最新一条(接口按 id 倒序)。
// 只有聊天页(城瘾小助手会话)用它,所以放在 chat/ 下(L08-141)。

function text(value) {
  return value == null ? '' : String(value).trim()
}

function positiveId(value) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
}

function parsePayload(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value
  if (typeof value !== 'string' || !value) return null
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch (e) { return null }
}

// items 不是数组 → null(整份不可信,页面显示读取失败);合法但没有举报进度 → []
function reportNoticeRows(items) {
  if (!Array.isArray(items)) return null
  const seen = {}
  const rows = []
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    if (!item || text(item.notification_type) !== 'SYSTEM_GOVERNANCE') continue
    const payload = parsePayload(item.payload_json)
    const reportId = positiveId(payload && payload.reportId)
    if (!reportId || !/^REPORT_/.test(text(payload.action)) || seen[reportId]) continue
    seen[reportId] = 1
    rows.push({
      key: String(item.id || reportId),
      // 标记已读用(POST /api/v1/community/notifications/{id}/read);没有通知 id 就不发
      notificationId: positiveId(item.id) ? String(positiveId(item.id)) : '',
      reportId: String(reportId),
      title: text(payload.publicNote) || '举报进度有更新',
      createTime: item.create_time == null ? '' : item.create_time,
      unread: item.read_at == null || item.read_at === '',
    })
  }
  return rows
}

// z25 真机(theme-pass-1219 REPORT 02:35):同一类型里自己帖文 / 评论 / 账号的处置、审核结果、申诉结论原来整类丢掉,
// 消息里一条都看不到。来源 CommunityPostServiceImpl notifyGovernance / notifyMember(SYSTEM_GOVERNANCE),action 见下表;
// 这里只给一句话,详情在 设置 › 帖文处置与申诉。
const GOVERNANCE_TITLES = {
  APPROVED: '帖文审核通过', REMOVED: '帖文未通过审核', MEDIA_RISKY_HIDDEN: '帖文图片待复核',
  LABEL: '帖文被加标签', DOWNRANK: '帖文推荐受限', SEARCH_EXCLUDE: '帖文暂不进搜索', INTERACTION_LIMIT: '帖文互动受限',
  HIDE_PENDING_REVIEW: '帖文暂时隐藏', REMOVE: '帖文已被下架', WARNING: '收到社区警告',
  POST_RATE_LIMIT: '发帖频率受限', COMMENT_TIMEOUT: '暂时不能评论', READ_ONLY: '账号暂为只读',
  TEMP_SUSPEND: '账号被临时停用', PERMANENT_BAN: '账号已被停用', COMMENT_REMOVE: '评论已被下架',
  APPEAL_SUBMITTED: '申诉已提交', APPEAL_UPHELD: '申诉结果：维持原处理', APPEAL_REVERSED: '申诉结果：已撤销处理',
  GUIDELINE_UPDATED: '社区规范已更新',
}

// 举报进度以外的治理通知(接口按 id 倒序);items 不是数组 → null
function governanceNoticeRows(items) {
  if (!Array.isArray(items)) return null
  return items.map((item) => {
    const payload = item && text(item.notification_type) === 'SYSTEM_GOVERNANCE' ? parsePayload(item.payload_json) : null
    const action = payload ? text(payload.action).toUpperCase() : ''
    if (!action || /^REPORT_/.test(action) || positiveId(payload.reportId)) return null
    return { notificationId: positiveId(item.id) ? String(positiveId(item.id)) : '', action,
      title: GOVERNANCE_TITLES[action] || '社区处置有更新', unread: item.read_at == null || item.read_at === '' }
  }).filter(Boolean)
}

// 标记已读的幂等键:后端要求 8–96 字符,同键重放只记一次回执
function makeReadRequestId(notificationId, nowMs, randomPart) {
  const id = positiveId(notificationId)
  const now = Number(nowMs) || Date.now()
  const rand = text(randomPart) || Math.random().toString(36).slice(2, 10)
  return ('ntr-' + id + '-' + now.toString(36) + '-' + rand).slice(0, 96)
}

module.exports = { reportNoticeRows, governanceNoticeRows, GOVERNANCE_TITLES, makeReadRequestId }
