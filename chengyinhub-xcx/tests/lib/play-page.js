'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
function audioFactory(list) {
  return () => {
    const handlers = {}
    const ctx = {
      src: '', loop: false, volume: 1, paused: true, plays: 0, stops: 0, destroyed: false,
      play() { this.plays += 1; this.paused = false; (handlers.play || []).forEach(f => f()) },
      pause() { this.paused = true; (handlers.pause || []).forEach(f => f()) },
      stop() { this.stops += 1; this.paused = true; (handlers.stop || []).forEach(f => f()) },
      destroy() { this.destroyed = true },
      emit(name) { (handlers[name] || []).forEach(f => f()) },
      end() { this.paused = true; (handlers.ended || []).forEach(f => f()) },
    }
    ;['Play', 'Pause', 'Stop', 'Ended', 'Error', 'Waiting', 'Canplay'].forEach((n) => {
      ctx['on' + n] = (f) => { (handlers[n.toLowerCase()] = handlers[n.toLowerCase()] || []).push(f) }
    })
    list.push(ctx)
    return ctx
  }
}

function loadPlay() {
  const requests = []
  const audios = []
  global.getApp = () => ({
    globalData: { user_id: 9, statusBarHeight: 20, navBarHeight: 44, features: {} },
    isDevEnv: () => false, getUserID: () => 9, getAvatar: () => '',
    sendRequest: (options) => { requests.push(options) },
  })
  const storage = new Map()
  global.wx = {
    getStorageSync: key => (storage.has(key) ? storage.get(key) : ''), setStorageSync(key, value) { storage.set(key, value) },
    getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375, screenHeight: 812, safeArea: { bottom: 800 } }),
    getSystemInfoSync: () => ({ statusBarHeight: 20, windowWidth: 375, screenHeight: 812, safeArea: { bottom: 800 } }),
    getMenuButtonBoundingClientRect: () => ({ left: 300 }),
    showLoading() {}, hideLoading() {}, showToast() {}, setKeepScreenOn() {},
    createInnerAudioContext: audioFactory(audios),
    createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }) }),
  }
  let config = null
  global.Page = (cfg) => { config = cfg }
  const abs = path.join(ROOT, 'pages/play/index.js')
  const src = fs.readFileSync(abs, 'utf8')
  const dir = path.dirname(abs)
  const localRequire = (id) => require(id.startsWith('.') ? path.resolve(dir, id) : id)
  new Function('Page', 'getApp', 'wx', 'require', 'module', 'exports', src)(global.Page, global.getApp, global.wx, localRequire, { exports: {} }, {})
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)) })
  page.setData = (patch, cb) => {
    Object.keys(patch || {}).forEach((key) => {
      const parts = key.split('.'); let o = page.data
      for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]] }
      o[parts[parts.length - 1]] = patch[key]
    })
    if (cb) cb()
  }
  return { page, audios, requests }
}

module.exports = { loadPlay, audioFactory }
