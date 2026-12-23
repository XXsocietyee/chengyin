/* 在浏览器里：把 Page(…) 装成 dice-shot 认得的大组件，照小程序的先后叫生命周期，请求交给外面的假服务器。页面自己的代码一行不改。 */
window.M7N = (() => {
  const quiet = () => { const f = () => quiet(); return new Proxy(f, { get: (t, k) => (k === 'then' ? undefined : typeof k === 'symbol' ? t[k] : f), set: () => true }) }
  const M = { self: null, misses: {}, err: [] }
  const reply = (o, ok, res) => { if (!o || typeof o !== 'object') return Promise.resolve(res); Promise.resolve().then(() => { const f = ok ? o.success : o.fail; if (f) f(res); if (o.complete) o.complete(res) }) }
  // 截图工具的假 wx 之上再垫一层：页面会叫到、和画面没关系的，给个空的
  const EXTRA = (R) => ({
    getSetting: (o) => reply(o, 1, { authSetting: {} }), getNetworkType: (o) => reply(o, 1, { networkType: 'wifi' }), getStorageInfoSync: () => ({ keys: [], currentSize: 0, limitSize: 10240 }),
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }), getBatteryInfoSync: () => ({ level: 80, isCharging: false }), getMenuButtonBoundingClientRect: () => ({ width: 87, height: 32, left: R.W - 94, right: R.W - 7, top: R.safe.top + 4, bottom: R.safe.top + 36 }),
    showModal: (o) => reply(o, 1, { confirm: true, cancel: false }), onError() {}, offError() {}, getUserProfile: (o) => reply(o, 0, {}),
    loadFontFace(o) { const url = (/url\(["']?([^"')]+)/.exec(o.source) || [])[1] || '', file = /ma-shan/.test(url) ? 'mashan' : /wenkai/i.test(url) ? 'wenkai-sub' : ''; M.fonts = Object.assign(M.fonts || {}, { [o.family]: file || '没有：' + url })
      if (!file) { reply(o, 0, { errMsg: 'loadFontFace:fail' }); return } const free = R.vt.hold(), f = new FontFace(o.family, 'url(/site/assets/fonts/' + file + '.woff2)'); f.load().then((x) => { document.fonts.add(x); reply(o, 1, {}) }, () => reply(o, 0, {})).then(free) },
  })
  M.wrap = () => {
    const make = window.makeWx
    window.makeWx = (R, q) => {
      M.R = R; const base = make(R, q), extra = EXTRA(R), has = new Set(Object.keys(R.fake)), log = R.log
      return new Proxy(R.fake, { set(t, k, v) { extra[k] = v; return true }, get(t, k) {
        if (typeof k === 'symbol') return t[k]; if (k in extra) return extra[k]; if (has.has(k) || k === 'worklet') return base[k]
        M.misses[k] = (M.misses[k] || 0) + 1
        if (/^create|Manager$/.test(k)) return () => quiet()
        return (o) => (/^(on|off)/.test(k) ? undefined : /Sync$/.test(k) ? '' : reply(o, 0, { errMsg: k + ':fail 截图里没有' }))
      } })
    }
  }
  M.app = { globalData: {}, getAuthorization: () => 't', getUserID: () => 1, isDevEnv: () => false, networkStatus: null, getRequestErrorMessage: (r, m) => m, getUserRole: () => '', _loginEpoch: 1, ['__proto__']: new Proxy({}, { has: () => true, get: () => undefined }),   // 没写的一律是空的，和真的 app 上没这个字段一样
    sendRequest: (r) => { const free = M.R.vt.hold(); window.__srv({ method: r.method || 'GET', url: r.url, data: JSON.parse(JSON.stringify(r.data || {})) }).then((x) => { try { if (x) r.success(x); else r.fail({ errMsg: 'request:fail' }) } catch (e) { M.err.push(r.url + ' ' + e.stack) } }).then(free) } }
  M.page = (Component) => (cfg) => {
    const methods = {}, own = {}; Object.keys(cfg).forEach((k) => { if (k === 'data') return; (typeof cfg[k] === 'function' ? methods : own)[k] = cfg[k] })
    Component({ options: { virtualHost: false }, data: cfg.data, methods: Object.assign(methods, {
      // WebView 的 this.animate：直接落到最后一帧，时间到了回话
      animate(sel, frames, ms, cb) { const last = frames[frames.length - 1] || {}, css = {}; Object.entries(last).forEach(([k, v]) => { if (/^(opacity|transform|height|width|top|left)$/.test(k)) css[k] = v }); M.R.find(this.__inst, sel).forEach((e) => e.animate([{}, css], { duration: ms || 1, fill: 'forwards' })); setTimeoutV(() => { if (typeof cb === 'function') cb.call(this) }, ms || 0) },
      clearAnimation(sel, o, cb) { const f = typeof o === 'function' ? o : cb; if (f) setTimeoutV(() => f.call(this), 0) },
      openHelpPanel: methods.openHelpPanel }),
    lifetimes: { created() { Object.assign(this, own); M.self = this }, attached() { this.options = M.query; if (this.onLoad) this.onLoad(M.query); if (this.onShow) this.onShow() }, ready() { if (this.onReady) this.onReady() } } })
  }
  const setTimeoutV = (f, ms) => M.R.vt.setTimeout(f, ms)
  M.query = { topicId: '1' }
  /** 开一页 */
  M.open = async (o) => {
    M.wrap(); const demo = window.PACK.mods[window.PACK.demo], assets = o.assets
    demo[0] = (m) => { m.exports = { scenes: { play: { component: true, app: M.app, assets } } } }
    M.query = o.query; await window.SHOT.open({ scene: 'play', look: o.look, pal: o.pal, pet: 'peng', w: o.w, h: o.h, reduced: false })
    document.getElementById('phone').style.cssText = `width:${o.w}px;height:${o.h}px;background:#000;overflow:hidden;position:relative`   // 截图工具默认给的主题色拿掉，页面自己没给的就露黑
    M.vt = window.SHOT.vt
  }
  M.adv = async (ms, step) => { await M.vt.adv(ms, step || 32) }
  M.stage = () => { const c = M.self.selectComponent('#diceStage'); return c && c.data ? c : null }
  M.part = (n) => { const s = M.stage(); return s && s.selectComponent(n === 'run-pet' ? '#pet' : '#' + n) }
  M.now = () => { const d = M.self.data, s = M.stage(); return { scene: d.dice.scene, dice: d.dice.on, ready: d.dice.ready, intro: d.storyIntro && d.storyIntro.show, full: d.chapterFull, paras: (d.chapterParas || []).length, screen: d.screen, tip: d.emptyTip, loading: d.loading, parts: s ? Object.keys(s.data.d) : null, still: s && s.data.still, notice: s && s.data.notice } }
  return M
})()
