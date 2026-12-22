// 绑定手机号遇到「号码已有账号」:同意 → 短信 → 合并。只走现有确认框,任何一步取消都不改会话。
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { offerAccountLink } = require('../../pages/topic/shared/utils/account-link.js')
const { bindWxPhone } = require('../../pages/topic/utils/wx-phone-bind.js')

const PHONE = '13800138001'
const OFFER = { code: 500, errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED', nextStep: 'VERIFY_SMS', phone: PHONE, msg: '该手机号已有账号' }
const JOINED = { code: 200, result: 'JOINED', token: 't2', data: { id: 9, userType: 1, avatar: '', nickname: '小王', role: 'player' } }
let h

beforeEach(() => {
  h = { requests: [], dialogs: [], sessions: [], out: [], masks: 0, userId: 7 }
  global.getCurrentPages = () => []
  global.wx = {
    showModal: (o) => h.dialogs.push(o),
    showLoading: () => { h.masks += 1 },
    hideLoading: () => { h.masks -= 1 },
  }
  h.app = {
    getUserID: () => h.userId,
    sendRequest: (r) => h.requests.push(r),
    getSession: () => ({ applySnapshot: (s) => h.sessions.push(s) }),
  }
})

const offer = (res) => offerAccountLink(h.app, res, (r) => h.out.push(r))
const last = (list) => list[list.length - 1]
const answer = (body) => last(h.requests).success(body)
const urls = () => h.requests.map((r) => r.url)

function reachCode() {
  assert.equal(offer(OFFER), true)
  last(h.dialogs).success({ confirm: true })
  answer({ code: 200, msg: 'ok' })
}
function enterCode(code) { last(h.dialogs).success({ confirm: true, content: code }) }

test('其它失败不接手,页面照旧提示', () => {
  for (const res of [undefined, { code: 500, msg: 'x' }, { ...OFFER, phone: '' }, { ...OFFER, nextStep: 'CONFIRM' },
    { code: 500, errorCode: 'ACCOUNT_LINK_BUSY' }]) assert.equal(offer(res), false)
  assert.equal(h.dialogs.length + h.requests.length + h.out.length, 0)
})

test('先说明再发短信:取消时一个请求都不发', () => {
  offer(OFFER)
  assert.match(h.dialogs[0].content, /138\*\*\*\*8001/)
  assert.doesNotMatch(h.dialogs[0].content, new RegExp(PHONE))
  h.dialogs[0].success({ confirm: false })
  assert.deepEqual(h.out, [{ ok: false, msg: '' }])
  assert.equal(h.requests.length, 0)
})

test('同意 → 短信 → 合并,换成原账号的登录', () => {
  reachCode()
  enterCode(' 123456 ')
  assert.deepEqual(last(h.requests).data, { phone: PHONE, code: '123456' })
  answer({ code: 500, errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED', nextStep: 'CONFIRM', linkTicket: 'tk' })
  assert.deepEqual(last(h.requests).data, { linkTicket: 'tk' })
  answer(JOINED)
  assert.deepEqual(urls(), ['/api/sms/send', '/api/account/phone/link', '/api/account/phone/link/confirm'])
  assert.equal(h.dialogs.length, 2, '同意只问一次')
  assert.equal(h.sessions[0].authorization, 't2')
  assert.equal(h.sessions[0].user_id, 9)
  assert.deepEqual(h.out, [{ ok: true, phone: PHONE, switched: true }])
  assert.equal(h.masks, 0)
})

test('保留的是当前账号:换上新登录,页面接着往下走', () => {
  reachCode(); enterCode('123456')
  answer({ code: 500, nextStep: 'CONFIRM', linkTicket: 'tk', errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED' })
  answer({ ...JOINED, data: { ...JOINED.data, id: 7 } })
  assert.equal(h.sessions.length, 1)
  assert.deepEqual(h.out, [{ ok: true, phone: PHONE, switched: false }])
})

test('号码已是当前账号的:不动会话', () => {
  reachCode(); enterCode('123456')
  answer({ code: 200, result: 'ALREADY_LINKED' })
  assert.equal(h.sessions.length, 0)
  assert.deepEqual(h.out, [{ ok: true, phone: PHONE }])
})

test('验证码格式不对不提交;验证码错误可以重填,不重发短信', () => {
  reachCode()
  const box = last(h.dialogs)
  assert.equal(box.editable, true)
  assert.equal(box.inputType, 'number')
  // 无宿主时 utils/modal.js 用同一份参数重开并把提示放进占位文字
  enterCode('12')
  assert.equal(urls().length, 1)
  assert.match(last(h.dialogs).placeholderText, /数字验证码/)
  enterCode('111111')
  answer({ code: 500, errorCode: 'ACCOUNT_LINK_CODE_INVALID', msg: '验证码错误或已过期' })
  assert.match(last(h.dialogs).content, /错误或已过期/)
  enterCode('222222')
  assert.deepEqual(urls(), ['/api/sms/send', '/api/account/phone/link', '/api/account/phone/link'])
  assert.equal(h.out.length, 0)
  answer({ code: 200, result: 'ALREADY_LINKED' })
  assert.equal(h.masks, 0)
})

test('短信没发出去、断网、票据过期:说明原因,会话不变', () => {
  offer(OFFER); last(h.dialogs).success({ confirm: true })
  answer({ code: 500, msg: '今日验证码发送次数已达上限，请明天再试' })
  assert.equal(last(h.out).msg, '今日验证码发送次数已达上限，请明天再试')

  offer(OFFER); last(h.dialogs).success({ confirm: true })
  last(h.requests).fail()
  assert.equal(last(h.out).msg, '网络错误，请重试')

  reachCode(); enterCode('123456')
  answer({ code: 500, nextStep: 'CONFIRM', linkTicket: 'tk', errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED' })
  const sent = h.requests.length
  last(h.requests).fail()
  assert.equal(h.requests.length, sent, '票据不重发')
  assert.match(last(h.out).msg, /重新打开小程序/)

  reachCode(); enterCode('123456')
  answer({ code: 500, errorCode: 'ACCOUNT_LINK_TICKET_INVALID', msg: '确认已过期，请重新验证手机号' })
  assert.equal(last(h.out).msg, '确认已过期，请重新验证手机号')
  assert.equal(h.sessions.length, 0)
  assert.equal(h.masks, 0)
})

test('两边都有内容等情况:不发短信,给客服入口', () => {
  for (const code of ['ACCOUNT_LINK_REVIEW_REQUIRED', 'ACCOUNT_LINK_IDENTIFIER_CONFLICT', 'ACCOUNT_LINK_ACCOUNT_UNAVAILABLE']) {
    assert.equal(offer({ code: 500, errorCode: code, msg: 'x' }), true)
    assert.equal(last(h.dialogs).contact, true)
    last(h.dialogs).complete({})
    assert.deepEqual(last(h.out), { ok: false, msg: '' })
  }
  assert.equal(h.requests.length, 0)
})

test('途中换了登录:回包作废,不写会话', () => {
  reachCode(); enterCode('123456')
  h.userId = 8
  answer({ ...JOINED, data: { ...JOINED.data, id: 7 } })
  assert.equal(h.sessions.length, 0)
  assert.deepEqual(h.out, [{ ok: false, msg: '' }])
  assert.equal(h.masks, 0)
})

test('结算层的绑定入口接上同一流程', () => {
  bindWxPhone(h.app, { errMsg: 'getPhoneNumber:ok', code: 'c' }, (r) => h.out.push(r))
  answer(OFFER)
  assert.equal(h.dialogs.length, 1)
  assert.equal(h.out.length, 0, '流程没走完前页面保持忙碌态')
})
