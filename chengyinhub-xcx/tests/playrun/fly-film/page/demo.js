'use strict'
// 假的下载和播放器：地址照给，片子换成一格一格的图（https://web/f/<第几格>.jpg），时间听假时钟的。
const say = (o, r, e) => setTimeout(() => (r ? o.success && o.success(r) : o.fail && o.fail({ errMsg: e })), 0)
const get = (u) => globalThis.fetch(u)   // 截图工具把 fetch 盖掉了，页面代码用不到，假下载要用
const wx = {
  request(o) { get(o.url).then((r) => r.json().catch(() => '').then((data) => say(o, { statusCode: r.status, data })), () => say(o, null, 'request:fail')) },
  downloadFile(o) { get(o.url).then((r) => say(o, { statusCode: r.status, tempFilePath: o.url }), () => say(o, null, 'downloadFile:fail')) },
  getFileSystemManager: () => ({ readFile(o) { get(o.filePath).then((r) => r.text()).then((t) => say(o, { data: t.substr(o.position || 0, o.length) }), () => say(o, null, 'readFile:fail')) } }),
  createVideoContext: () => ({ pause() { globalThis.VIDEO && (globalThis.VIDEO.on = false) }, seek() {}, playbackRate(r) { globalThis.VIDEO && (globalThis.VIDEO.rate = r) } }),
}
module.exports = { scenes: { 片子: { component: true, wx, props: ({ look, pal }) => ({ look, pal }) } } }
