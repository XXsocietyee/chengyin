'use strict'
// 真 index.js + 真 reveal.wxs / sky.js，假钟 16 毫秒一格。时刻从最后一次滚动算起。
const fs = require('node:fs'), path = require('node:path'), RT = require('../m7-a/runtime.js')
const DIR = path.join(__dirname, '../../../pages/playrun/components/story-pic'), H = 800, FH = 260, STEP = 16
const wxsSrc = fs.readFileSync(path.join(DIR, 'reveal.wxs'), 'utf8')
let def, now = 0, timers = [], seq = 0
const wait = (f, ms) => { timers.push({ id: ++seq, at: now + (ms || 0), f }); return seq }, clear = (id) => { timers = timers.filter((t) => t.id !== id) }
global.wx = Object.assign(global.wx || {}, { getWindowInfo: () => ({ windowHeight: H }) })
{ const src = fs.readFileSync(path.join(DIR, 'index.js'), 'utf8'), req = (p) => require(path.join(DIR, p)); new Function('Component', 'require', 'setTimeout', 'clearTimeout', src)((d) => { def = d }, req, wait, clear) }

/** 一个滚动区，里面放几张图。list = [{ y0, h, fit, seen, src }]；skyline 真假；look 哪一套 */
function stage(list, { sky = false, look = 'stardust', reduced = false, link = true } = {}) {
  timers = []
  const W = RT.worklet(), raw = W.shared, anims = new Set()
  // 会动的共享变量：timing 收下以后每格往前走，写别的值就停
  const shared = (v) => { const s = raw(v), o = { get value() { return s.value }, set value(n) { if (o._a) { anims.delete(o._a); o._a = null } if (n && n.ms) { const a = o._a = { from: s.value, to: n.to, at: now, ms: n.ms, put: (x) => { s.value = x }, end: () => { o._a = null } }; anims.add(a) } else s.value = n } }; return o }
  global.wx.worklet = Object.assign(W, { shared: (v) => shared(v), run: W.run, timing: (to, q) => ({ to, ms: q.duration }), cancelAnimation: (s) => { s.value = s.value + 0 } })
  const top = shared(0), S = { top: 0, raf: [], pics: [], writes: 0 }
  const q = (get) => () => { const x = { select: () => x, fields: () => x, boundingClientRect: () => x, exec: (cb) => cb([get()]) }; return x }
  const host = { createSelectorQuery: q(() => ({ top: 0, height: H, scrollTop: S.top })), animate() {}, clearAnimation() {}, _dicePicCrowd: S.crowd }
  const cover = require('../../../pages/play/utils/dice-cover.js').methods()
  host._dicePicCrowd = function (c, h) { return cover._dicePicCrowd.call({ _picAll: S.pics.map((p) => p.c) }, c, h) }
  S.host = host
  function add(o) {
    const P = { y0: o.y0, h: o.h || FH, log: [], moving: 0 }, rect = () => ({ top: P.y0 - S.top, height: P.c && P.c.data.fail ? 0 : P.h })
    const m = { exports: {} }; new Function('module', 'getDate', wxsSrc)(m, () => ({ getTime: () => now }))
    const root = { _s: {}, getState() { return this._s }, getBoundingClientRect: rect }
    let was, ios = []
    const paint = (s) => { S.writes += 1; P.moving = now; P.last = s }
    const owner = { selectAllComponents: () => (c.data.open ? [] : c.data.wins.map(() => ({ setStyle: (s) => paint(s.transform) }))), requestAnimationFrame: (f) => S.raf.push(f), callMethod: (n) => c[n]() }
    const live = {}
    const c = P.c = RT.make(def, { id: o.id || 'sp-' + S.pics.length, renderer: sky ? 'skyline' : 'webview',
      render: () => { if (c.data.go !== was) { const ov = was; was = c.data.go; m.exports.go(was, ov, owner, root) } },
      host: { createSelectorQuery: q(rect),
        createIntersectionObserver: () => { let b = { top: 0, bottom: 0 }, dead = false; const io = { relativeToViewport(v) { b = v; return io }, observe(s, cb) { io.tick = () => { if (dead) return; const r = rect(), t = Math.max(r.top, -b.top), e = Math.min(r.top + r.height, H + b.bottom), n = r.height > 0 && e > t; if (n !== io.on) { io.on = n; cb({ intersectionRatio: n ? 1 : 0 }) } }; ios.push(io) }, disconnect() { dead = true; ios = ios.filter((x) => x !== io) } }; return io },
        applyAnimatedStyle: (s, up, _, cb) => { const id = ++seq; live[id] = W.run(up, (v) => { if (s !== '.sp__im') paint(v.transform) }); if (cb) cb({ styleId: id }) }, clearAnimatedStyle: (s, ids) => ids.forEach((i) => { if (live[i]) live[i](); delete live[i] }) } })
    P.look = () => ios.slice().forEach((x) => x.tick())
    P.live = live
    c.set({ look, reduced, data: { id: o.id || 'c' + S.pics.length, src: 'a.jpg', alt: '', seen: !!o.seen, h: 0, fit: !!o.fit, r: o.fit ? 0.6 : 0 } })
    S.pics.push(P)
    c.attach(); if (link) c.link({ host, scroll: '.st', top: sky ? top : undefined })
    if (o.load !== false) c.onLoad({ detail: {} })
    return P
  }
  S.go = (ms) => { for (const end = now + ms; now < end;) { now += STEP; anims.forEach((a) => { const k = Math.min(1, (now - a.at) / a.ms); a.put(a.from + (a.to - a.from) * k); if (k >= 1) { anims.delete(a); a.end() } }); timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at).forEach((t) => { clear(t.id); t.f() }); S.pics.forEach((p) => p.look()); const f = S.raf; S.raf = []; f.forEach((g) => g()) } }
  /** 手把正文拖到 t，用 ms 毫秒 */
  S.scroll = (t, ms) => { const from = S.top, n = Math.max(1, Math.round(ms / STEP)); for (let i = 1; i <= n; i += 1) { S.top = from + (t - from) * i / n; if (sky) { top.value = S.top; S.pics.forEach((p) => { if (p.c.moved) p.c.moved() }) } S.go(STEP) } }
  S.moving = () => S.pics.filter((p) => !p.c.data.open && p.y0 - S.top < H && now - p.moving < STEP * 1.5 && p.moving).length
  S.drop = (P) => { P.c.detach(); S.pics = S.pics.filter((x) => x !== P) }
  S.shift = (dy) => S.pics.forEach((p) => { p.y0 += dy })   // 上面的正文加了、收了，没人告诉组件
  S.add = add; S.now = () => now
  list.forEach(add); S.go(STEP)
  return S
}
module.exports = { stage, H, FH, STEP, DIR }
