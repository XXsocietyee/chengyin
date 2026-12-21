'use strict'
// z25 真机(theme-pass-1219 REPORT 02:35):消息里只看得到报名成功 / 退款,自己帖文的处置、账号停用、申诉都没有。
// 后端 CommunityPostServiceImpl notifyGovernance / notifyMember(SYSTEM_GOVERNANCE)→ COMMUNITY_NOTIFICATION outbox →
// community_notification 照写;小程序只在城瘾小助手里读 /api/v1/community/notifications,而且只留举报进度(REPORT_*),
// 其余整类丢掉。现在小助手顶部多一行「帖文处置与申诉」入口:最新一条的一句话 + 未读数,点开到 设置 › 帖文处置与申诉。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const xcx = path.resolve(__dirname, '../..')
const repo = path.resolve(xcx, '..')
const read = (p) => fs.readFileSync(path.join(xcx, p), 'utf8')
const notices = require('../../subpackageB/pages/im/chat/report-notices.js')
const SERVICE = 'chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/CommunityPostServiceImpl.java'
const CHAT = 'subpackageB/pages/im/chat/index.js'

const row = (id, payload, readAt) => ({ id, notification_type: 'SYSTEM_GOVERNANCE', payload_json: JSON.stringify(payload), read_at: readAt == null ? null : readAt, create_time: '2026-12-20 23:36:00' })

test('z25 治理通知整形:举报进度以外的 SYSTEM_GOVERNANCE 都留下,有一句话,顺序照接口', () => {
  const items = [
    row(9, { action: 'TEMP_SUSPEND', enforcementId: 7 }),
    row(8, { reportId: 41, action: 'REPORT_STAGE_RESOLVED' }),
    row(7, { action: 'REMOVED', postId: 89 }, '2026-12-20 23:40:00'),
    { id: 6, notification_type: 'SOCIAL', payload_json: '{"action":"LIKE"}' },
    row(5, { action: 'SOMETHING_NEW' }),
  ]
  const rows = notices.governanceNoticeRows(items)
  assert.deepEqual(rows.map((r) => [r.notificationId, r.action, r.title, r.unread]), [
    ['9', 'TEMP_SUSPEND', '账号被临时停用', true],
    ['7', 'REMOVED', '帖文未通过审核', false],
    ['5', 'SOMETHING_NEW', '社区处置有更新', true],
  ])
  assert.equal(notices.governanceNoticeRows(null), null)
  // 举报进度那份不受影响
  assert.deepEqual(notices.reportNoticeRows(items).map((r) => r.reportId), ['41'])
})

test('z25 合同:后端发出的每个治理 action 都有中文一句话', () => {
  const svc = fs.readFileSync(path.join(repo, SERVICE), 'utf8')
  const enforcements = svc.match(/Set<String> ENFORCEMENTS = set\(([^)]*)\)/)[1].match(/"([A-Z_]+)"/g).map((s) => s.slice(1, -1))
  const literal = ['APPROVED', 'REMOVED', 'MEDIA_RISKY_HIDDEN', 'APPEAL_SUBMITTED', 'GUIDELINE_UPDATED', 'COMMENT_REMOVE', 'APPEAL_UPHELD', 'APPEAL_REVERSED']
  assert.match(svc, /"COMMENT_" \+ type/); assert.match(svc, /"APPEAL_" \+ decision/)
  for (const a of enforcements.concat(literal)) assert.ok(notices.GOVERNANCE_TITLES[a], a)
})

function loadChat(responder) {
  const file = path.join(xcx, CHAT)
  const requests = [], nav = []
  let config = null
  const prev = { getApp: global.getApp, Page: global.Page, wx: global.wx, getCurrentPages: global.getCurrentPages }
  global.getApp = () => ({ globalData: { statusBarHeight: 20, navBarHeight: 44 }, sendRequest: (o) => { requests.push(o); responder(o) } })
  global.Page = (c) => { config = c }
  global.wx = { navigateTo: (o) => { nav.push(o.url); if (o.complete) o.complete() }, showToast: () => {}, getSystemInfoSync: () => ({ windowWidth: 375 }) }
  global.getCurrentPages = () => [{}, {}]
  delete require.cache[file]
  require(file)
  const vm = Object.assign({}, config, { setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb() } })
  vm.data = JSON.parse(JSON.stringify(config.data))
  return { vm, requests, nav, restore: () => Object.assign(global, prev) }
}

test('z25 城瘾小助手:有治理通知就出「帖文处置与申诉」入口(最新一条 + 未读),点开到设置并逐条标已读', () => {
  let readAt = null
  const h = loadChat((o) => {
    if (o.url === '/api/v1/community/notifications') o.success({ code: 200, data: { items: [row(9, { action: 'TEMP_SUSPEND' }, readAt), row(8, { reportId: 41, action: 'REPORT_STAGE_RESOLVED' })] } })
    else if (o.url === '/api/v1/community/notifications/9/read') { readAt = 'x'; o.success({ code: 200 }) }
  })
  try {
    h.vm.data.type = 2
    h.vm.loadReportEntry()
    assert.deepEqual(h.vm.data.govEntry, { title: '账号被临时停用' })
    assert.equal(h.vm.data.govUnread, 1)
    assert.equal(h.vm.data.reportUnread, 1, '举报进度另算')
    h.vm.openPostGovernance()
    assert.deepEqual(h.nav, ['/pages/shezhi/shezhi?open=governance'])
    assert.ok(h.requests.some((r) => r.url === '/api/v1/community/notifications/9/read' && r.method === 'POST'))
    assert.equal(h.vm.data.govUnread, 0)
    assert.equal(h.vm.data.reportUnread, 1, '只标处置通知')
  } finally { h.restore() }
  const none = loadChat((o) => o.success({ code: 200, data: { items: [] } }))
  try { none.vm.loadReportEntry(); assert.equal(none.vm.data.govEntry, null, '没有就不出') } finally { none.restore() }
  const fail = loadChat((o) => o.fail({}))
  try { fail.vm.loadReportEntry(); assert.equal(fail.vm.data.govEntry, null) } finally { fail.restore() }
})

test('z25 入口 wxml 与设置页直达', () => {
  const wxml = read('subpackageB/pages/im/chat/index.wxml')
  assert.match(wxml, /wx:if="\{\{type == 2 && govEntry\}\}" class="sys-entry" bindtap="openPostGovernance"/)
  assert.match(read('pages/shezhi/shezhi.js'), /if \(options && options\.open === 'governance'\) this\.openPostGovernance\(\);/)
})
