'use strict'
// 照真城市做的片子接进开场和结局路线图：配得上、下好了才用；一样不对就整段走抽象路线，不半路换、不把站放错。
//   node --test tests/playrun/fly-film/*.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), S = require('./sample.js')
const X = path.join(__dirname, '../../..'), F = require(X + '/pages/playkit/utils/film.js'), RF = require(X + '/pages/play/utils/route-fly.js'), fly = require(X + '/pages/play/utils/play-fly.js').methods()
const LOOK = { style: 'PAPER', palette: 'BLUE' }, MP4 = 'ftyp', wait = (ms) => new Promise((r) => { setTimeout(r, ms) })

test('camera 的最后一格：站落在线上、都在画面里才认；坏一处就当没有', () => {
  const e = F.endOf(S.camera()); assert.deepEqual(e.at, S.at); assert.equal(e.route.length, S.road.length); assert.equal(e.len, 1200)
  const bad = (f) => { const c = S.camera(), l = c.cam[c.cam.length - 1]; l.route = l.route.map((p) => p.slice()); f(c, l); return F.endOf(c) }
  assert.equal(bad((c, l) => { l.stops[2] = null }), null, '站在镜头背后'); assert.equal(bad((c, l) => { l.stops[2] = [0.1, 0.1] }), null, '站不在线上'); assert.equal(bad((c, l) => { l.route[3] = [1.2, 0.5] }), null, '线出了画面')
  assert.equal(bad((c) => { c.stopAt.pop() }), null, '站数对不上'); assert.equal(bad((c) => { c.stopAt.reverse() }), null, '先后乱了'); for (const c of [null, '', {}, { cam: [] }]) assert.equal(F.endOf(c), null)
})

/** 假的手机：记下要了哪些地址 */
function phone(t, answer = {}) {
  const asked = [], was = global.wx, jobs = []
  // 下载回调还会再读一次临时文件，等这一批触发的回调全部结束。
  const say = (o, k, r) => jobs.push(new Promise(resolve => setTimeout(() => {
    if (r) o.success(r)
    else o.fail({ errMsg: 'fail' })
    resolve()
  }, 0)))
  const drain = async () => { while (jobs.length) await Promise.all(jobs.splice(0)) }
  const at = (u) => { asked.push(u); const k = Object.keys(answer).find((n) => u.endsWith(n)); return k ? answer[k] : 'ok' }
  global.wx = {
    getImageInfo: (o) => say(o, 0, at(o.src) === 'ok' && { path: 'wx:' + o.src.split('/').pop() }),
    request: (o) => { const a = at(o.url), list = o.url === S.FILM_BASE + '1.json' ? S.filmList() : /1\.json$/.test(o.url) ? S.manifest() : S.camera(); say(o, 0, a !== 'off' && { statusCode: a === 'ok' ? 200 : 404, data: a === 'ok' ? list : 'x' }) },
    downloadFile: (o) => { const a = at(o.url); say(o, 0, a !== 'off' && { statusCode: a === 'ok' || a === 'page' ? 200 : 404, tempFilePath: a === 'page' ? 'tmp-page' : 'tmp-film' }) },
    getFileSystemManager: () => ({ readFile: (o) => say(o, 0, { data: o.filePath === 'tmp-page' ? 'tml>' : MP4 }) }), getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
  }; t.after(() => { global.wx = was }); return { asked, drain }
}
const get = async (t, look, answer) => { const { asked, drain } = phone(t, answer), L = RF.layoutFromManifest(S.manifest()); F.fetchFilm(look, L, S.BASE); await drain(); return { asked, film: L.film } }
test('外观、配色对得上才去下；对不上一个地址都不要', async (t) => {
  const { asked, film } = await get(t, LOOK); assert.deepEqual(asked.sort(), Object.values(S.FILM).map((n) => S.BASE + n).sort()); assert.deepEqual(Object.keys(film).sort(), ['end', 'first', 'key', 'last', 'map', 'src']); assert.ok(F.ready(film, 'paper', 'blue')); assert.ok(!F.ready(film, 'paper', 'red'))
  for (const look of [{ style: 'PAPER', palette: 'RED' }, { style: 'CYBER', palette: 'BLUE' }, { style: 'PAPER' }, null]) { const r = await get(t, look); assert.deepEqual(r.asked, []); assert.equal(r.film, null) }
})
test('片子没有、断网、下来是一页报错的字：不给播；末格和位置还能给路线图用', async (t) => {
  for (const how of ['404', 'off', 'page']) { const { film } = await get(t, LOOK, { '.mp4': how }); assert.ok(!film.src && !F.ready(film, 'paper', 'blue'), how); assert.ok(film.map && film.end, how) }
  for (const f of ['a-first.jpg', 'a-last.jpg']) { const { film } = await get(t, LOOK, { [f]: 'off' }); assert.ok(!F.ready(film, 'paper', 'blue'), f) }
  const { film } = await get(t, LOOK, { 'camera.json': '404' }); assert.ok(F.ready(film, 'paper', 'blue')); assert.equal(film.end, undefined)
})
test('页面：拿到清单、站点对得上才开始下；站点换过了不下。线路清单没写 film 也照样有片子', async (t) => {
  const page = (nodes) => ({ ...fly, _look: LOOK, _flyBase: S.BASE, _filmBase: S.FILM_BASE, _flyPatchKm() {}, _briefBg() {}, setData(p) { Object.assign(this.data, p) }, data: { topicId: 1, nodes, dice: { on: true }, routeFly: {}, storyIntro: {} } })
  const run = async (nodes) => { const { asked, drain } = phone(t), p = page(nodes); p._flyPrep(); await wait(60); await drain(); clearTimeout(p._flyLate); return { asked, p } }
  // node 的 require 没有 async：自己给一个，把这份页面方法重新跑一遍
  const file = require.resolve(X + '/pages/play/utils/play-fly.js'), src = fs.readFileSync(file, 'utf8'), m = { exports: {} }, req = (k) => require(path.resolve(path.dirname(file), k)); req.async = (k) => Promise.resolve().then(() => req(k)); new Function('require', 'module', 'exports', src)(req, m, m.exports); Object.assign(fly, m.exports.methods())
  const a = await run(S.nodes()); assert.equal(a.asked.filter((u) => /a-/.test(u)).length, 5, a.p._flyWhy); assert.ok(F.ready(a.p._flyLayout.film, 'paper', 'blue')); assert.equal(a.p._flyLayoutFor(a.p._flyLayout).film, a.p._flyLayout.film)
  const b = await run(S.nodes().map((n) => ({ ...n, lng: n.lng + 0.05 }))); assert.deepEqual(b.asked, [S.FILM_BASE + '1.json', S.BASE + '1.json'])
  assert.equal(RF.layoutFromManifest({ ...S.manifest(), film: undefined }).film, null)
})

/* ---------- 片子的清单另一份 ---------- */
const OLD = S.BASE + '1.json', NEW = S.FILM_BASE + '1.json'
const OLD_FILM = { 'paper-blue': { video: 'old.mp4', first: 'old-first.jpg', last: 'old-last.jpg', map: 'old-map.jpg', camera: 'old-camera.json' } }   // 线路清单里写着的 film：谁都不该去下
const ok = (data) => ({ statusCode: 200, data }), line = () => ok(S.manifest(OLD_FILM))
/** 进页，两份清单什么时候回来由用例说；别的请求当场回 */
async function enter(t, { dice = true, look = LOOK, more = {} } = {}) {
  const { asked, drain } = phone(t), was = global.wx.request, held = {}, ready = []
  global.wx.request = (o) => { if (o.url !== OLD && o.url !== NEW) return was(o); asked.push(o.url); held[o.url] = o }
  const p = { ...fly, _look: look, _flyBase: S.BASE, _filmBase: S.FILM_BASE, _flyPatchKm() {}, _briefBg() {}, _flyDraw() {}, _maybeLeg() { ready.push(1) }, setData(q) { Object.assign(this.data, q) }, data: { topicId: 1, nodes: S.nodes(), dice: { on: dice }, routeFly: {}, storyIntro: {} }, ...more }
  p._flyPrep(); t.after(() => clearTimeout(p._flyLate))
  const back = async (u, r) => { if (r) held[u].success(r); else held[u].fail({ errMsg: 'request:fail' }); await wait(30); await drain() }
  return { p, asked, held, ready, back, film: () => p._flyLayout && p._flyLayout.film, files: () => asked.filter((u) => u !== OLD && u !== NEW) }
}
const WANT = Object.values(S.FILM).map((n) => S.BASE + n).sort()

test('掷骰的线：两份清单一起发；新清单后回来，路线图不等它，回来了照样下', async (t) => {
  const e = await enter(t); assert.deepEqual(e.asked.slice().sort(), [NEW, OLD].sort())
  await e.back(OLD, line()); assert.equal(e.ready.length, 1, 'ready 被片子清单拖住了'); assert.ok(e.p._flyLayout); assert.equal(e.film(), null, '线路清单里的 film 还在读'); assert.deepEqual(e.files(), [])
  await e.back(NEW, ok(S.filmList())); assert.deepEqual(e.files().sort(), WANT); assert.ok(F.ready(e.film(), 'paper', 'blue')); assert.equal(e.ready.length, 1)
})
test('掷骰的线：新清单先回来，线路清单到了才下，ready 的时刻不变', async (t) => {
  const e = await enter(t); await e.back(NEW, ok(S.filmList())); assert.deepEqual(e.files(), []); assert.equal(e.p._flyLayout, null); assert.equal(e.ready.length, 0)
  await e.back(OLD, line()); assert.equal(e.ready.length, 1); assert.deepEqual(e.files().sort(), WANT); assert.ok(F.ready(e.film(), 'paper', 'blue'))
})
test('掷骰的线：新清单不回来、断网、404、回来一页网页、没写 film、外观配色对不上，都当没有片子', async (t) => {
  for (const [how, r, look] of [['不回来'], ['断网', null], ['404', { statusCode: 404, data: S.filmList() }], ['网页', ok('<html>oops</html>')], ['没写 film', ok({})], ['空的', ok(null)], ['配色不对', ok(S.filmList()), { style: 'PAPER', palette: 'RED' }]]) {
    const e = await enter(t, { look: look || LOOK }); await e.back(OLD, line()); if (how !== '不回来') await e.back(NEW, r)
    assert.equal(e.ready.length, 1, how); assert.ok(e.p._flyLayout.baked, how); assert.ok(!e.film(), how); assert.deepEqual(e.files(), [], how); assert.equal(e.asked.length, 2, how + '：重试了')
  }
})
test('掷骰的线：新清单回来时已经换了线、换了布局，不认', async (t) => {
  for (const swap of [(p) => { p._flyFor = '2' }, (p) => { p._flyLayout = { film: null } }]) {
    const e = await enter(t); await e.back(OLD, line()); const L = e.p._flyLayout; swap(e.p); await e.back(NEW, ok(S.filmList())); assert.deepEqual(e.files(), []); assert.equal(L.film, null); assert.ok(!e.film())
  }
})
test('没开掷骰：只要线路清单这一份，清单里写着 film 也不读', async (t) => {
  const e = await enter(t, { dice: false }); assert.deepEqual(e.asked, [OLD]); await e.back(OLD, line()); assert.deepEqual(e.asked, [OLD]); assert.equal(e.ready.length, 1); assert.equal(e.film(), null)
})
test('预览递了本地清单：一个请求都不发', async (t) => {
  const e = await enter(t, { more: { _flyManifest: S.manifest(), data: { topicId: 1, isPreview: true, nodes: S.nodes(), dice: { on: true }, routeFly: {}, storyIntro: {} } } }); assert.deepEqual(e.asked, []); assert.ok(e.p._flyLayout)
})

/* ---------- 开场组件 ---------- */
const L = () => ({ ...RF.layoutFromManifest(S.manifest()), film: { key: 'paper-blue', src: 'wx:film', first: 'wx:first', last: 'wx:last' } })
function mount(t, props = {}) {
  let def, id = 0, now = 0; const timers = new Map(), ctx = { rate: 1 }, keep = { C: global.Component, w: global.wx, a: global.getApp, st: setTimeout, ct: clearTimeout, si: setInterval, ci: clearInterval, now: Date.now }, seen = []
  global.Component = (d) => { def = d }; global.getApp = () => ({ globalData: {} }); global.wx = { getWindowInfo: () => ({ windowWidth: props.w || 390, windowHeight: props.h || 844 }), nextTick() {}, vibrateShort() {}, createVideoContext: () => ({ pause() {}, playbackRate: (r) => { ctx.rate = r } }) }
  global.setTimeout = (fn, ms = 0) => { timers.set(++id, { fn, at: now + ms }); return id }; global.clearTimeout = (k) => timers.delete(k); global.setInterval = () => 0; global.clearInterval = () => {}; Date.now = () => now
  t.after(() => { Object.assign(global, { Component: keep.C, wx: keep.w, getApp: keep.a, setTimeout: keep.st, clearTimeout: keep.ct, setInterval: keep.si, clearInterval: keep.ci }); Date.now = keep.now })
  const file = X + '/pages/playkit/components/route-fly/index.js'; delete require.cache[require.resolve(file)]; require(file)
  const c = { data: { ...def.data, layout: L(), img: '', kind: 'light', glow: '#1f2dab', me: '我', card: { quick: true, dice: true, stats: [], chs: [] }, look: 'paper', pal: 'blue', reducedMotion: false, hold: false, video: {}, ...props }, setData(o, cb) { const was = this.data; this.data = { ...was, ...o }; seen.push(o); if (cb) cb(); for (const k of ['hold', 'cardOn']) if (k in o && o[k] !== was[k]) def.observers[k].call(this, o[k]) }, triggerEvent: (n) => seen.push(n), createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }), fields: () => ({ exec() {} }) }), selectAll: () => ({ fields: () => ({ exec() {} }) }) }), ...def.methods }
  let ran = 0; c.play = () => { ran++; c._begun = true }; c._celebrate = () => {}; def.lifetimes.attached.call(c)
  const go = (ms) => { const end = now + ms; for (;;) { const n = [...timers].filter(([, q]) => q.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!n) break; timers.delete(n[0]); now = n[1].at; n[1].fn() } now = end }
  return { c, go, ctx, seen, def, timers, played: () => ran }
}
const WXML = fs.readFileSync(X + '/pages/playkit/components/route-fly/index.wxml', 'utf8'), WXSS = fs.readFileSync(X + '/pages/playkit/components/route-fly/index.wxss', 'utf8')
test('开场：首格先垫着，旧的「我」、站钉、旗子整层不露；播完末格先盖上再拆视频，停一下路线卡才上', (t) => {
  const m = mount(t), { c } = m; assert.equal(c.data.film, true); assert.equal(c.data.filmA, 'wx:first'); assert.equal(c.data.filmB, 'wx:last'); assert.equal(c.data.vsrc, 'wx:film'); assert.equal(c.data.vshow, false); assert.equal(m.played(), 0)
  assert.match(WXML, /\{\{film \? 'is-film' : ''\}\}/); assert.match(WXSS, /\.is-film \.m3, [^{]*\{ opacity:0; \}/)
  c.onVMeta({ detail: { duration: 5 } }); assert.equal(m.ctx.rate, 1.25, '最多快四分之一'); m.go(80); c.onVPlay(); assert.equal(c.data.vshow, true); m.go(4000); assert.equal(c.data.filmEnd, false, '片子没放完就收了'); assert.equal(c.data.cardOn, false); c.onVEnd()
  assert.equal(c.data.filmEnd, true); assert.equal(c.data.vmode, 'video', '末格盖上那一下视频还在底下'); assert.equal(c.data.cardOn, false); m.go(130); assert.equal(c.data.vmode, 'end'); assert.equal(c.data.vsrc && c.data.vshow, false); assert.equal(c.data.filmA, ''); assert.equal(c.data.cardOn, false)
  m.go(600); assert.equal(c.data.cardOn, true); assert.equal(c.data.film, true, '不掉回抽象路线'); assert.equal(m.played(), 0)
})
test('开场：放不快就照 5 秒放完；放完了却没说一声，按时长再等 1.5 秒收', (t) => { const m = mount(t); m.c.onVMeta({ detail: { duration: 5 } }); m.c.onVPlay(); m.go(6400); assert.equal(m.c.data.filmEnd, false); m.go(200); assert.equal(m.c.data.filmEnd, true); m.go(800); assert.equal(m.c.data.cardOn, true) })
test('开场：没有片子的线路，第一章前那一遍还是 4 秒那套：片子按剩下的时间放，到点就收', (t) => { const m = mount(t, { layout: { ...L(), film: null }, video: { srcs: ['a.mp4'], posters: ['a.jpg'] } }); m.c.onVMeta({ detail: { duration: 5 } }); assert.equal(m.ctx.rate, 2); m.c.onVPlay(); m.go(2949); assert.equal(m.c.data.cardOn, false); m.go(2); assert.equal(m.c.data.cardOn, true) })
test('开场：点跳过直接到末格，路线卡马上来；末格停着的时候再点也一样；多点几下不乱', (t) => {
  const a = mount(t); a.c.onVPlay(); a.go(400); a.c.onSkip(); a.go(1); assert.ok(a.c.data.filmEnd && a.c.data.cardOn); a.c.onSkip(); a.c.onVEnd(); a.go(200); assert.equal(a.c.data.vmode, 'end')
  const b = mount(t, { card: { stats: [], chs: [] } }); b.c.onVPlay(); b.go(5000); b.c.onVEnd(); b.go(200); assert.equal(b.c.data.cardOn, false); b.c.onSkip(); assert.equal(b.c.data.cardOn, true)
})
test('开场：配色不对、少一样、章间那一段：一点片子的影子都没有', (t) => {
  const none = (p) => { const { c } = mount(t, p); assert.equal(c.data.film, false); assert.equal(c.data.filmA + c.data.filmB + c.data.vmode, ''); return c }
  none({ pal: 'red' }); none({ look: 'cyber' }); for (const k of ['src', 'first', 'last']) { const l = L(); delete l.film[k]; none({ layout: l }) } none({ layout: { ...L(), film: S.manifest().film } }); none({ card: { leg: true, a: 1, b: 2 } })
})
test('开场：没开播就坏了、一直不开播，整段走抽象路线；开播以后报错不半路换', (t) => {
  for (const f of [(m) => m.c.onVErr(), (m) => m.go(901), (m) => m.c.onFilmErr()]) { const m = mount(t); f(m); assert.equal(m.c.data.film, false); assert.equal(m.c.data.vmode, ''); assert.equal(m.played(), 1); m.go(5000); assert.equal(m.c.data.filmEnd, false) }
  const m = mount(t); m.c.onVPlay(); m.go(500); m.c.onVErr(); m.c.onFilmErr(); assert.equal(m.c.data.vmode, 'video'); assert.equal(m.played(), 0); m.go(9800); assert.ok(m.c.data.filmEnd && m.c.data.cardOn)
})
test('开场：备着的时候等首格解好才说好了；首格坏了悄悄换成抽象路线', (t) => {
  const a = mount(t, { hold: true }); assert.equal(a.c.data.vmode, ''); assert.ok(!a.seen.includes('set')); a.c.onFilmLoad(); assert.ok(a.seen.includes('set')); a.c.setData({ hold: false }); assert.equal(a.c.data.vmode, 'video')
  const b = mount(t, { hold: true }); b.c.onFilmErr(); assert.ok(b.seen.includes('set')); b.c.setData({ hold: false }); assert.equal(b.c.data.vmode, ''); assert.equal(b.played(), 1)
})
test('开场：减弱动态直接停在末格，不播；走到一半拆掉，定时器一个不剩', (t) => {
  const a = mount(t, { reducedMotion: true }); assert.ok(a.c.data.filmEnd && a.c.data.cardOn); assert.equal(a.c.data.vmode, 'end'); assert.equal(a.played(), 0)
  const b = mount(t); b.c.onVPlay(); b.go(100); b.c.onVEnd(); b.def.lifetimes.detached.call(b.c); const n = b.seen.length; b.go(9000); assert.equal(b.seen.length, n)
})
test('出处一直看得见：片子在就写，压在路线卡的暗底上面，在「跳过」下面不碰着；字和底的对比够 4.5', () => {
  assert.match(WXML, /<text class="vm__attr fv__attr" wx:if="\{\{film\}\}">/); const rule = (k) => { const i = WXSS.indexOf(k + ' {'); assert.ok(i >= 0, k); return WXSS.slice(i, WXSS.indexOf('}', i)) }, base = rule('.is-film .fv__attr'); assert.match(base, /z-index:6;/)
  const [, bottom, pad] = /bottom:calc\((\d+)px[^;]*;[^}]*padding:(\d+)px/.exec(base), skip = Number(/\.fv__skip \{[^}]*bottom:calc\((\d+)px/.exec(WXSS)[1]); assert.ok(Number(bottom) + Number(pad) * 2 + 10 < skip, '碰到跳过')
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }, hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  for (const k of ['.is-film .fv__attr', '.m3--light.is-film .fv__attr']) { const q = rule(k), [r, g, b, a] = /background:rgba\(([^)]*)\)/.exec(q)[1].split(',').map(Number), ink = lum(hex(/[^-]color:(#\w{6})/.exec(q)[1])); for (const under of [0, 255]) { const bg = lum([r, g, b].map((v) => v * a + under * (1 - a))), c = (Math.max(ink, bg) + 0.05) / (Math.min(ink, bg) + 0.05); assert.ok(c >= 4.5, `${k} 底下 ${under}：${c.toFixed(1)}`) } }
})
