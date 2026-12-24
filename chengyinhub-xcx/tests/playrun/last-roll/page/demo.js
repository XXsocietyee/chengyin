'use strict'
// 假的那一半：没有手机的文件、断网、手机的共享变量。kit.js 开页前把 CFG 放好
const none = () => {}, fail = (o) => o && o.fail && o.fail({ errMsg: 'fail' })
const fs = { access: fail, readFile: fail, mkdir: fail, unlink: fail, readdir: fail, copyFile: fail }
/** 手机上动画样式用的共享变量：给 timing 就照时间走 */
const shared = (v) => { let from = v, to = v, t0 = 0, ms = 0; return { get value() { const k = ms ? Math.min(1, (Date.now() - t0) / ms) : 1; return from + (to - from) * k }, set value(n) { const now = this.value; if (n && typeof n === 'object') { from = now; to = n.to; ms = n.ms; t0 = Date.now() } else { from = to = n; ms = 0 } } } }
const wx = { worklet: { shared, timing: (to, o) => ({ to, ms: o.duration }), Easing: { linear: 0 } }, loadFontFace: fail, onError: none, offError: none, onNetworkStatusChange: none, offNetworkStatusChange: none, downloadFile: fail, getFileSystemManager: () => fs, createVideoContext: () => ({ play: none, pause: none }) }
module.exports = { scenes: { 最后一掷: { component: true, props: {}, steps: [], assets: {}, wx, app: { globalData: { statusBarHeight: 47, navBarHeight: 44 }, networkStatus: { isConnected: true, subscribe: () => none, isOnline: () => true, connected: true } } } } }
