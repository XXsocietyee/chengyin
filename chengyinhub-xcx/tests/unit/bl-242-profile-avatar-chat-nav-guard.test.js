'use strict'

// BL-242:个人主页头像「编辑资料」(经 onAvatarTap 转 goUserInfo)与他人主页「发消息」(先 /api/im/start 再跳聊天页)
// 连点只跳一次 / 只发一次请求;回包无 conversationId、网络失败、HTTP 异常三路都清锁并提示;complete 或 pageLifetimes.show 后可再跳。
// 2026-12-04:「发消息」已按 #46(bc8da555)下线,本文件只保留头像导航锁与「私聊发起已移除」的守卫。
const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const PROFILE = 'subpackageMember/components/cy/profile/index.js'

const navs = []
global.wx = {
  showToast() {}, hideToast() {}, showLoading() {}, hideLoading() {},
  getStorageSync() { return '' }, setStorageSync() {},
  stopPullDownRefresh() {}, startPullDownRefresh() {},
  navigateTo(o) { navs.push(o) }, navigateBack() {}, reLaunch() {}, switchTab() {},
  setNavigationBarTitle() {}, previewImage() {}, vibrateShort() {}, pageScrollTo() {},
  getSystemInfoSync() { return {} }, getAppBaseInfo() { return {} },
}

function mountProfile() {
  navs.length = 0
  const requests = []
  const tips = []
  let definition = null
  const app = {
    globalData: { statusBarHeight: 20, navBarHeight: 44 },
    getUserID: () => '9',
    getUserRole: () => 'player',
    getUserType: () => 1,
    isDevEnv: () => false,
    getPageSize: () => 10,
    getRequestErrorMessage: (res, fallback) => (res && res.msg) || fallback,
    sendRequest(request) { requests.push(request) },
    tips(msg) { tips.push(msg) },
  }
  global.getApp = () => app
  global.Component = (def) => { definition = def }
  delete require.cache[require.resolve(path.join(ROOT, PROFILE))]
  require(path.join(ROOT, PROFILE))
  const component = Object.assign({}, definition.methods, {
    data: JSON.parse(JSON.stringify(definition.data)),
  })
  component.setData = (patch) => { Object.assign(component.data, patch) }
  component.pageShow = definition.pageLifetimes.show
  component.requests = requests
  component.tips = tips
  component.chatRequests = () => requests.filter((r) => r.url === '/api/im/start')
  return component
}

for (const [view, merchant, url] of [['玩家', false, '/pages/gerenziliao/gerenziliao'], ['商家视角', true, '/pages/merchant/decor/index']]) {
  test(`BL-242:${view}本人主页连点头像只跳 1 次,complete 后可再跳`, () => {
    const c = mountProfile()
    Object.assign(c.data, { isSelf: true, isMerchantView: merchant })
    c.onAvatarTap(); c.onAvatarTap()
    assert.equal(navs.length, 1)
    assert.equal(navs[0].url, url)
    navs[0].complete()
    c.onAvatarTap()
    assert.equal(navs.length, 2)
  })

  test(`BL-242:${view}头像跳转后 pageLifetimes.show 兜底清锁`, () => {
    const c = mountProfile()
    Object.assign(c.data, { isSelf: true, isMerchantView: merchant })
    c._profileAttached = true
    c._profileShown = false
    c._syncProfileReducedMotion = () => {}
    c.onAvatarTap()
    try { c.pageShow.call(c) } catch (_) { /* 兜底清锁在 show 首行,后续刷新与本卡无关 */ }
    c.onAvatarTap()
    assert.equal(navs.length, 2)
  })
}

test('BL-242:他人主页头像不跳转也不上锁', () => {
  const c = mountProfile()
  c.data.isSelf = false
  c.onAvatarTap()
  assert.equal(navs.length, 0)
  c.goSetting()
  assert.equal(navs.length, 1)
})

// 2026-12-04:#46(bc8da555)微信审核合规移除了他人主页「发消息」,onStartChat 随之删除(静态闸 U3 孤儿)。
// 原「发消息连点/失败清锁」用例测的是已下线入口,改为守住「组件不再暴露发起私聊的处理器」;
// 头像与其它导航共用 _navigating 锁的用例保留。
test('BL-242/#46:主页组件不再暴露 onStartChat,任何入口都不发 /api/im/start', () => {
  const c = mountProfile()
  Object.assign(c.data, { subjectIsMerchant: false, userId: 42, isSelf: false })
  assert.equal(typeof c.onStartChat, 'undefined', '他人主页 1v1 私聊发起已按 #46 下线')
  c.onAvatarTap(); c.goSetting()
  assert.equal(c.chatRequests().length, 0)
  assert.equal(navs.length, 1, '负控:普通导航照常可用')
})
