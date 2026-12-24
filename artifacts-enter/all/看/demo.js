'use strict'
// 验收台里假的那一半：登录、请求、换页。真的都在两页自己的代码里。globalThis.CFG 由 run.js 给。
let seq = 0
if (typeof wx !== 'undefined') globalThis.WX = wx
module.exports = { scenes: { site: { component: true, at: [0], props: {}, app: {}, wx: {} } } }
const C = globalThis.CFG, vt = () => globalThis.SHOT.vt
const send = (r) => {
  if (C.off && C.off()) { setTimeout(() => { (r.fail || (() => {}))({ errMsg: 'request:fail' }); (r.complete || (() => {}))({}) }, 30); return { abort() {} } }
  const done = vt().hold()
  globalThis.CALL({ url: r.url, method: r.method || 'GET', data: r.data || {} }).then((x) => { setTimeout(() => { if (x) (r.success || (() => {}))(x); else (r.fail || (() => {}))({ errMsg: 'request:fail' }); (r.complete || (() => {}))(x) }, C.slow || 40); done() })
  return { abort() {} }
}
const s = module.exports.scenes.site, OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/'
s.assets = { [OSS + 'xfer-20261223/pets5-1/']: '/img/pet/', [OSS + 'xfer-20261223/pets5-2/']: '/img/pet/', [OSS + 'finale-enter/']: '/img/enter/' }   // 线上的图换成本地的
s.app = { globalData: { navBarHeight: 44, userInfo: {} }, getUserID: () => 1, getImgUrl: (u) => u, getImgListUrl: () => [], checkLogin: () => true, isLogin: () => true, getOpenID: () => '', getAuthorization: () => 't', getPageSize: () => 10, getTotalPage: () => 1, getRequestErrorMessage: (r, m) => m, isDevEnv: () => false, sendRequest: send, networkStatus: { subscribe: () => () => {} }, _loginEpoch: 0 }
const go = (o, keep) => {
  const wx = globalThis.WX, u = o.url.split('?'), route = u[0].replace(/^\//, ''), options = Object.fromEntries((u[1] || '').split('&').filter(Boolean).map((q) => q.split('=')))
  globalThis.GONE.push({ t: vt().now(), kind: keep ? 'navigateTo' : 'redirectTo', url: o.url })
  if (C.stuck) { setTimeout(() => o.fail && o.fail({}), 20); return }
  seq += 1
  const next = { route, options, k: seq }
  if (keep) wx.PAGES.push(next); else wx.PAGES[wx.PAGES.length - 1] = next
  wx.SITE.go(/signup/.test(route) ? 'w' : 'p', seq)
  setTimeout(() => { if (o.success) o.success({}); if (o.complete) o.complete({}) }, 0)
}
s.wx = {
  PAGES: [], redirectTo: (o) => go(o), navigateTo: (o) => go(o, true), reLaunch: (o) => go(o), navigateBack: () => { globalThis.GONE.push({ t: vt().now(), kind: 'navigateBack', url: '' }) },
  getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }), getStorageInfoSync: () => ({ keys: [], currentSize: 0, limitSize: 10240 }), getSetting: (o) => o.success && o.success({ authSetting: {} }), getNetworkType: (o) => o.success && o.success({ networkType: 'wifi' }),
  onError() {}, offError() {}, getUpdateManager: () => ({ onUpdateReady() {}, onCheckForUpdate() {}, onUpdateFailed() {} }), loadFontFace: (o) => { if (o.fail) o.fail({}) }, getFileSystemManager: () => null,
  getBatteryInfoSync: () => ({ level: 80 }), getImageInfo: (o) => { if (o.fail) o.fail({}); return Promise.resolve({}) },
}
globalThis.GONE = []
