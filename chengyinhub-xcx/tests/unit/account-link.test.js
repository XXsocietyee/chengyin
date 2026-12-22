const { test } = require('node:test')
const assert = require('node:assert/strict')
const { offerAccountSwitch } = require('../../utils/account-link.js')

function setup(confirm) {
  const h = { requests: [], relaunched: [], sessions: [], dialog: null }
  global.getCurrentPages = () => []
  global.wx = {
    showToast() {},
    showModal: (o) => { h.dialog = o; o.success({ confirm }) },
    reLaunch: (o) => h.relaunched.push(o.url),
  }
  h.app = { sendRequest: (r) => h.requests.push(r), getSession: () => ({ applySnapshot: (s) => h.sessions.push(s) }) }
  return h
}
const OFFER = { code: 500, msg: '这个手机号已有账号「小王」', linkTicket: 'a'.repeat(32) }

test('没有切换凭证时不接手,页面照旧提示', () => {
  const h = setup(true)
  assert.equal(offerAccountSwitch(h.app, { code: 500, msg: 'x' }, '/p'), false)
  assert.equal(offerAccountSwitch(h.app, undefined, '/p'), false)
  assert.equal(h.dialog, null)
})

test('取消不发请求;确认后落原账号会话并重新打开页面', () => {
  const no = setup(false)
  assert.equal(offerAccountSwitch(no.app, OFFER, '/p'), true)
  assert.equal(no.requests.length, 0)

  const h = setup(true)
  offerAccountSwitch(h.app, OFFER, '/pages/topic/index/index?id=7')
  assert.match(h.dialog.content, /小王/)
  assert.equal(h.requests[0].url, '/api/member/link/confirm')
  assert.deepEqual(h.requests[0].data, { ticket: OFFER.linkTicket })
  h.requests[0].success({ code: 200, token: 't2', data: { id: 9, userType: 1, nickname: '小王', role: 'player' } })
  assert.equal(h.sessions[0].authorization, 't2')
  assert.equal(h.sessions[0].user_id, 9)
  assert.deepEqual(h.relaunched, ['/pages/topic/index/index?id=7'])
})

test('切换失败不动当前会话', () => {
  const h = setup(true)
  offerAccountSwitch(h.app, OFFER, '/p')
  h.requests[0].success({ code: 500, msg: '确认已过期，请重新验证手机号' })
  assert.equal(h.sessions.length, 0)
  assert.equal(h.relaunched.length, 0)
})
