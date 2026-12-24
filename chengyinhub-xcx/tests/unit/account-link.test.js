// 绑定手机号遇到「号码已有账号」:同意 → 短信 → 合并。只走现有确认框,任何一步取消都不改会话。
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { offerAccountLink } = require('../../pages/topic/shared/utils/account-link.js')
const { isJoining, clearJoining } = require('../../pages/gerenziliao/shared/utils/account-link-joining.js')
const { bindWxPhone } = require('../../pages/topic/utils/wx-phone-bind.js')

const PHONE = '13800138001'
const OFFER = { code: 500, errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED', nextStep: 'VERIFY_SMS', phone: PHONE, msg: '该手机号已有账号' }
const JOINED = { code: 200, result: 'JOINED', token: 't2', data: { id: 9, userType: 1, avatar: '', nickname: '小王', role: 'player' } }
let h

beforeEach(() => {
  h = { requests: [], dialogs: [], sessions: [], out: [], masks: 0, userId: 7, storage: {} }
  global.getCurrentPages = () => []
  global.wx = {
    showModal: (o) => h.dialogs.push(o),
    showLoading: () => { h.masks += 1 },
    hideLoading: () => { h.masks -= 1 },
    getStorageSync: (k) => (k in h.storage ? h.storage[k] : ''),
    setStorageSync: (k, v) => { h.storage[k] = v },
    removeStorageSync: (k) => { delete h.storage[k] },
  }
  h.app = {
    getUserID: () => h.userId,
    sendRequest: (r) => h.requests.push(r),
    getSession: () => ({ applySnapshot: (s) => h.sessions.push(s) }),
  }
})

const offer = (res, opts) => offerAccountLink(h.app, res, (r) => h.out.push(r), opts)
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

const TITLE = '这个号码需要客服处理'
const REVIEW_SMS = { code: 500, errorCode: 'ACCOUNT_LINK_REVIEW_REQUIRED', nextStep: 'VERIFY_SMS', phone: PHONE, msg: 'x' }
const REVIEW_OPEN = { code: 500, errorCode: 'ACCOUNT_LINK_REVIEW_REQUIRED', reviewOpen: true, phone: PHONE, msg: 'x' }

test('其它要客服处理的情况:两个入口同一套标题、文案和按钮,没有「继续支付」,看不出是哪一种', () => {
  const shown = []
  for (const opts of [undefined, { paying: true }]) {
    for (const code of ['ACCOUNT_LINK_REVIEW_REQUIRED', 'ACCOUNT_LINK_IDENTIFIER_CONFLICT', 'ACCOUNT_LINK_ACCOUNT_UNAVAILABLE']) {
      assert.equal(offer({ code: 500, errorCode: code, msg: 'x' }, opts), true)
      const d = last(h.dialogs)
      shown.push(JSON.stringify([d.title, d.content, d.confirmText, d.showCancel, d.contact]))
      d.onContact()
      d.complete({ confirm: true })
      assert.deepEqual(last(h.out), { ok: false, msg: '' })
    }
  }
  assert.deepEqual([...new Set(shown)], [JSON.stringify([TITLE, '请联系客服处理。', '知道了', false, true])])
  assert.equal(h.requests.length, 0)
  assert.deepEqual(h.storage, {}, '没有客服申请就不显示「合并处理中」')
})

test('两边都有内容:先验短信,第一句就说明由客服合并', () => {
  offer(REVIEW_SMS, { paying: true })
  const d = h.dialogs[0]
  assert.equal(d.title, '合并到一个账号？')
  assert.equal(d.content, '138****8001 已有一个城瘾账号。验证短信后，客服会帮你合并，两边都会保留。')
  assert.equal(d.confirmText, '获取验证码'); assert.equal(d.cancelText, '取消')
  assert.equal(h.requests.length, 0)
  d.success({ confirm: true })
  assert.deepEqual(last(h.requests).data, { phone: PHONE })
  answer({ code: 200 }); enterCode('123456')
  answer({ code: 500, errorCode: 'ACCOUNT_LINK_REVIEW_REQUIRED', reviewOpen: true }) // 这一步的回包不带号码
  const choice = last(h.dialogs)
  assert.deepEqual([choice.title, choice.content, choice.confirmText, choice.cancelText, choice.contact, choice.showCancel],
    [TITLE, '先付款，合并交给客服，两边都会保留。', '继续支付', '取消', true, undefined])
  assert.equal(h.out.length, 0)
  choice.success({ confirm: true })
  assert.deepEqual(h.out, [{ ok: true, phone: PHONE, reviewOpen: true }])
  assert.equal(h.sessions.length, 0, '登录不变')
  assert.equal(h.masks, 0)
})

test('客服合并这条路,每一步取消都回到原处', () => {
  offer(REVIEW_SMS, { paying: true }); last(h.dialogs).success({ confirm: false })
  offer(REVIEW_SMS, { paying: true }); last(h.dialogs).success({ confirm: true }); answer({ code: 200 })
  last(h.dialogs).success({ confirm: false })
  offer(REVIEW_OPEN, { paying: true }); last(h.dialogs).success({ confirm: false })
  assert.deepEqual(h.out, [{ ok: false, msg: '' }, { ok: false, msg: '' }, { ok: false, msg: '' }])
  assert.deepEqual(urls(), ['/api/sms/send'])
})

test('confirm 接口也可能回客服申请', () => {
  offer(OFFER, { paying: true }); last(h.dialogs).success({ confirm: true }); answer({ code: 200 })
  enterCode('123456')
  answer({ code: 500, nextStep: 'CONFIRM', linkTicket: 'tk', errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED' })
  answer({ code: 500, errorCode: 'ACCOUNT_LINK_REVIEW_REQUIRED', reviewOpen: true })
  last(h.dialogs).success({ confirm: true })
  assert.deepEqual(h.out, [{ ok: true, phone: PHONE, reviewOpen: true }])
})

test('说过「两边都保留」之后变成会停用空账号:重新问一次,取消就不合并', () => {
  const reach = () => {
    offer(REVIEW_SMS); last(h.dialogs).success({ confirm: true }); answer({ code: 200 }); enterCode('123456')
    answer({ code: 500, nextStep: 'CONFIRM', linkTicket: 'tk', errorCode: 'ACCOUNT_LINK_CONFIRM_REQUIRED' })
  }
  reach()
  assert.match(last(h.dialogs).content, /空账号停用/)
  last(h.dialogs).success({ confirm: false })
  assert.equal(urls().includes('/api/account/phone/link/confirm'), false)
  assert.deepEqual(h.out, [{ ok: false, msg: '' }])
  reach()
  last(h.dialogs).success({ confirm: true })
  assert.deepEqual(last(h.requests).data, { linkTicket: 'tk' })
  answer(JOINED)
  assert.equal(last(h.out).switched, true)
})

test('从资料页进来:只有联系客服和知道了;点过联系客服才记下「处理中」,不存号码', () => {
  offer(REVIEW_OPEN)
  const d = last(h.dialogs)
  assert.deepEqual([d.title, d.content, d.confirmText, d.showCancel, d.contact], [TITLE, '合并交给客服，两边都会保留。', '知道了', false, true])
  assert.equal(isJoining(h.app), false)
  d.onContact()
  assert.equal(h.out.length, 0, '去客服会话再回来,弹窗还在')
  assert.equal(isJoining(h.app), true)
  assert.deepEqual(Object.keys(h.storage), ['accountLinkJoining_v1_7'])
  assert.doesNotMatch(JSON.stringify(h.storage), new RegExp(PHONE))
  d.complete({ confirm: true })
  assert.deepEqual(h.out, [{ ok: false, msg: '' }])

  h.userId = 8; assert.equal(isJoining(h.app), false, '换了会员看不到')
  h.userId = 7
  h.storage.accountLinkJoining_v1_7 = Date.now() - 31 * 24 * 3600 * 1000
  assert.equal(isJoining(h.app), false, '最多 30 天')
  h.storage.accountLinkJoining_v1_7 = Date.now()
  clearJoining(h.app)
  assert.deepEqual(h.storage, {})
})

test('结算层联系客服回来:同一个弹窗还能选继续支付', () => {
  offer(REVIEW_OPEN, { paying: true })
  last(h.dialogs).onContact()
  assert.equal(h.dialogs.length, 1); assert.equal(h.out.length, 0)
  last(h.dialogs).success({ confirm: true })
  assert.deepEqual(h.out, [{ ok: true, phone: PHONE, reviewOpen: true }])
})

test('弹窗开着时换了登录:继续支付、发短信、记录都作废', () => {
  offer(REVIEW_OPEN, { paying: true }); h.userId = 8
  last(h.dialogs).onContact(); last(h.dialogs).success({ confirm: true })
  h.userId = 7; offer(REVIEW_SMS); h.userId = 8; last(h.dialogs).success({ confirm: true })
  assert.deepEqual(h.out, [{ ok: false, msg: '' }, { ok: false, msg: '' }])
  assert.equal(h.requests.length, 0); assert.deepEqual(h.storage, {})
})

test('微信换号请求途中换了登录:回包不弹窗、不带回号码', () => {
  bindWxPhone(h.app, { errMsg: 'getPhoneNumber:ok', code: 'c' }, (r) => h.out.push(r))
  h.userId = 8
  answer(REVIEW_OPEN)
  assert.equal(h.dialogs.length, 0)
  assert.deepEqual(h.out, [{ ok: false, msg: '' }])
})

test('开关关闭:没有 errorCode,原文照旧提示,不弹窗、不写本机', () => {
  bindWxPhone(h.app, { errMsg: 'getPhoneNumber:ok', code: 'c' }, (r) => h.out.push(r))
  answer({ code: 500, msg: '该手机号已被绑定，请联系客服处理' })
  assert.deepEqual(h.out, [{ ok: false, msg: '该手机号已被绑定，请联系客服处理' }])
  assert.equal(h.dialogs.length, 0); assert.deepEqual(h.storage, {})
})

test('弹窗宿主:联系客服只回调、不关弹窗;没传 onContact 的旧调用不受影响', () => {
  let def
  const prev = global.Component
  const file = require.resolve('../../components/cy/modal-host/index.js')
  delete require.cache[file]
  global.Component = (d) => { def = d }
  try { require(file) } finally { global.Component = prev; delete require.cache[file] }
  const vm = Object.assign({ data: { ...def.data }, setData(p) { Object.assign(this.data, p) }, selectComponent: () => null }, def.methods)
  let taps = 0; const got = []
  vm.open({ contact: true, content: 'x', confirmText: '继续支付', cancelText: '取消', onContact: () => { taps += 1 }, success: (r) => got.push(r.confirm) })
  vm.onContact()
  assert.equal(taps, 1); assert.equal(vm.data.show, true); assert.equal(vm.data.showCancel, true); assert.deepEqual(got, [])
  vm.onConfirm()
  assert.deepEqual(got, [true])
  vm.open({ contact: true, content: 'x' }); vm.onContact()
  assert.equal(vm.data.show, true)
})

test('两份副本:account-link 逐字相同,account-link-joining 由资料页那份生成', () => {
  const copy = 'pages/topic/shared/utils/account-link-joining.js'
  assert.equal(require('node:fs').readFileSync(require('node:path').join(__dirname, '../..', copy), 'utf8'),
    require('../../scripts/gen-shared-copies.js').expectedCopy(copy, 'pages/gerenziliao/shared/utils/account-link-joining.js'))
  for (const name of ['account-link.js']) {
    const read = (p) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages', p, 'shared/utils', name), 'utf8')
    assert.equal(read('topic'), read('gerenziliao'))
  }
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

// ---------- 资料页手机号一行 ----------

function profilePage() {
  const file = require.resolve('../../pages/gerenziliao/gerenziliao.js')
  const prev = { getApp: global.getApp, Page: global.Page }
  let config
  Object.assign(h.app, { globalData: {}, tips() {} })
  Object.assign(global.wx, { showToast() {}, hideToast() {}, getWindowInfo: () => ({}), getSystemInfoSync: () => ({}), reLaunch() {} })
  global.getApp = () => h.app; global.Page = (c) => { config = c }
  delete require.cache[file]
  try { require(file) } finally { Object.assign(global, prev); delete require.cache[file] }
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)),
    setData(patch, cb) {
      Object.entries(patch).forEach(([k, v]) => { const ks = k.split('.'); const end = ks.pop(); ks.reduce((o, x) => o[x], this.data)[end] = v })
      if (cb) cb()
    } })
  page.data.loaded = true
  return page
}
const tapPhone = (page) => page.getPhoneNumber({ detail: { errMsg: 'getPhoneNumber:ok', code: 'c' } })
const linkReply = (body) => h.requests.filter((r) => r.url === '/api/getwxbindphone').pop().success(body)

test('资料页:联系过客服后显示「合并处理中」,再点还是同一流程,绑上号就恢复', () => {
  const page = profilePage()
  tapPhone(page); linkReply(REVIEW_OPEN)
  assert.equal(last(h.dialogs).confirmText, '知道了', '资料页没有继续支付')
  last(h.dialogs).complete({ confirm: true })
  assert.equal(page.data.phoneJoining, false, '没联系客服就还是未绑定')
  tapPhone(page); linkReply(REVIEW_OPEN)
  last(h.dialogs).onContact()
  page.onShow() // 从客服会话回来
  assert.equal(page.data.phoneJoining, true)
  last(h.dialogs).complete({ confirm: true })
  assert.equal(page.data.phoneJoining, true)
  assert.equal(page.data.userInfo.phone, '')
  tapPhone(page); linkReply(REVIEW_OPEN)
  assert.equal(h.dialogs.length, 3)
  tapPhone(page); linkReply({ code: 200, data: PHONE })
  assert.equal(page.data.phoneJoining, false)
  assert.equal(page.data.phoneMasked, '138****8001')
  assert.deepEqual(h.storage, {})
})

test('资料页:开关关闭时手机号一行与原来一样,不写本机', () => {
  const page = profilePage()
  tapPhone(page); linkReply({ code: 500, msg: '该手机号已被绑定，请联系客服处理' })
  page.onShow()
  assert.equal(h.dialogs.length, 0)
  assert.equal(page.data.phoneJoining, false)
  assert.deepEqual(h.storage, {})
})
