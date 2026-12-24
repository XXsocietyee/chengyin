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
s.assets = { [OSS + 'xfer-20261223/pets5-1/']: '/img/pet/', [OSS + 'xfer-20261223/pets5-2/']: '/img/pet/', [OSS + 'finale-enter/']: '/img/enter/', [OSS + 'finale-scene/v1/']: '/img/scene/' }   // 线上的图换成本地的
s.app = { globalData: { navBarHeight: 44, userInfo: {} }, getUserID: () => 1, getImgUrl: (u) => u, getImgListUrl: () => [], checkLogin: () => true, isLogin: () => true, getOpenID: () => '', getAuthorization: () => 't', getPageSize: () => 10, getTotalPage: () => 1, getRequestErrorMessage: (r, m) => m, isDevEnv: () => false, sendRequest: send, networkStatus: { subscribe: () => () => {} }, _loginEpoch: 0 }
// 新装的手机：CFG.late = { pack, img } 毫秒，pack 可以按分包分开写。分包从第一次要起算，到了才给；没到就换页，像微信那样黑着盖一层「加载中」
const came = {}, rootOf = (f) => (/(pages\/play|pages\/playrun|pages\/playkit|subpackagePass)\//.exec(f) || [])[1]
const later = (ms) => new Promise((f) => setTimeout(f, ms))
globalThis.PACKAGE = (f) => {
  const r = rootOf(String(f)), L = C.late
  if (!L || !r || (globalThis.WX.PAGES.length && globalThis.WX.PAGES[globalThis.WX.PAGES.length - 1].route.startsWith(r + '/'))) return Promise.resolve()
  if (C.off && C.off()) return later(200).then(() => { throw new Error('loadSubpackage:fail') })
  return came[r] || (came[r] = later(L.pack[r] === undefined ? L.pack.other || L.pack : L.pack[r]).then(() => { came[r].here = true }))
}
const go = (o, keep) => {
  if (C.late && /pages\/play\/index/.test(o.url) && !(came['pages/play'] || {}).here) {
    if (C.off && C.off()) { setTimeout(() => o.fail && o.fail({}), 200); return }
    const doc = globalThis.document, box = doc.createElement('div'); box.id = 'native-loading'; box.textContent = '加载中'; box.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:#000;color:#555;text-align:center;padding-top:400px'
    doc.body.appendChild(box); globalThis.LOADING = true
    globalThis.PACKAGE('/pages/play/x').then(() => { box.remove(); go(o, keep) }); return
  }
  const wx = globalThis.WX, u = o.url.split('?'), route = u[0].replace(/^\//, ''), options = Object.fromEntries((u[1] || '').split('&').filter(Boolean).map((q) => q.split('=')))
  globalThis.GONE.push({ t: vt().now(), kind: keep ? 'navigateTo' : 'redirectTo', url: o.url })
  if (C.stuck) { setTimeout(() => o.fail && o.fail({}), 20); return }
  seq += 1
  const next = { route, options, k: seq }
  if (keep) wx.PAGES.push(next); else wx.PAGES[wx.PAGES.length - 1] = next
  wx.SITE.go(/signup/.test(route) ? 'w' : 'p', seq)
  setTimeout(() => { if (o.success) o.success({}); if (o.complete) o.complete({}) }, 0)
}
// 图先下到手机里那一套（run-pet/store.js）：手机里一张没有，下来的都是全的，存不下就用临时的
const HEAD = (() => { const b = new ArrayBuffer(12), v = new DataView(b); v.setUint32(0, 0x52494646); v.setUint32(4, 100, true); v.setUint32(8, 0x57454250); return b })()
const FS = { readFile: (o) => (/^https?:/.test(o.filePath) ? o.success({ data: HEAD }) : o.fail({})), getFileInfo: (o) => (/^https?:/.test(o.filePath) ? o.success({ size: 108 }) : o.fail({})), mkdir: (o) => o.success({}), copyFile: (o) => o.fail({}), unlink: (o) => o.success({}) }
s.wx = {
  PAGES: [], redirectTo: (o) => go(o), navigateTo: (o) => go(o, true), reLaunch: (o) => go(o), navigateBack: () => { globalThis.GONE.push({ t: vt().now(), kind: 'navigateBack', url: '' }) },
  getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }), getStorageInfoSync: () => ({ keys: [], currentSize: 0, limitSize: 10240 }), getSetting: (o) => o.success && o.success({ authSetting: {} }), getNetworkType: (o) => o.success && o.success({ networkType: 'wifi' }),
  onError() {}, offError() {}, getUpdateManager: () => ({ onUpdateReady() {}, onCheckForUpdate() {}, onUpdateFailed() {} }), loadFontFace: (o) => { if (o.fail) o.fail({}) }, getFileSystemManager: () => (C.late ? FS : null), downloadFile: (o) => { const t = setTimeout(() => { if (C.off && C.off()) o.fail({}); else o.success({ statusCode: 200, tempFilePath: o.url }) }, C.late ? C.late.img : 0); return { abort() { clearTimeout(t) }, onProgressUpdate(f) { const beat = setInterval(f, 1000); setTimeout(() => clearInterval(beat), C.late ? C.late.img : 0) } } },
  getBatteryInfoSync: () => ({ level: 80 }), getImageInfo: (o) => { if (o.fail) o.fail({}); return Promise.resolve({}) },
}
globalThis.GONE = []
