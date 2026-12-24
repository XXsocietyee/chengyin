'use strict'
// 最后一掷 → 结局 → 路线图 → 护照，在无头浏览器里从头走一遍，时间是假的，每 100 毫秒看一次屏上是什么。
// 手机没看过：显卡是软件画的，Skyline 只照它的一条补上（动画样式盖过内联的透明度）。LAST_XCX=别的那份 chengyinhub-xcx 就拿老代码跑
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib')
let chromium = null; try { chromium = require('playwright').chromium } catch (e) { /* 没装就跳过 */ }
const X = path.resolve(process.env.LAST_XCX || path.join(__dirname, '../../..'))
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i += 1) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0) } return ~c >>> 0 }
const png = (w, h) => { const part = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([n, b, c]) }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; const row = Buffer.alloc(1 + w * 3, 0x90); row[0] = 0; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), part('IEND', Buffer.alloc(0))]) }
const WIDE = png(3360, 1260), TALL = png(2880, 1524), PIC = png(400, 300), HTML = {}

/** 页面打一次包，几条用例共用。替身照那一份代码的位置放，老代码也用现在的替身 */
function html(xcx = X) {
  if (HTML[xcx]) return HTML[xcx]
  let dir = path.join(__dirname, 'page'), made = ''
  if (xcx !== path.join(__dirname, '../../..')) { dir = made = path.join(xcx, 'tests/playrun/last-roll/page'); fs.cpSync(path.join(__dirname, 'page'), dir, { recursive: true }) }
  const { buildPage } = require(path.join(xcx, 'scripts/dice-shot/page.js')), read = fs.readFileSync; let page = ''
  fs.readFileSync = (f, ...o) => { const v = read(f, ...o); return /back-guard[\\/]index\.wxml$/.test(String(f)) ? String(v).replace('<page-container', '<view') : v }   // 返回守卫用的 page-container 截图工具没有，它不画东西（同 shut-seam）
  try { page = buildPage(dir, true).html } finally { fs.readFileSync = read }
  HTML[xcx] = page.replace("() => [{ route: 'pages/play/index', options: {} }]", () => '() => [window.STORY]')
    .replace("out.push({ k: `${pre}${n.i}`, t: n.t, comp: n.comp, a,", () => "const late = n.comp && window.LATE && window.LATE(n.t); if (late) Object.keys(a).forEach((k) => { if (!/^(class|style|id)$/.test(k)) delete a[k]; }); out.push({ k: `${pre}${n.i}`, t: late ? 'view' : n.t, comp: late ? undefined : n.comp, a,")   // 分包没下完时先顶着一个 view，同 componentPlaceholder
  return HTML[xcx]
}

/** 屏上现在是什么。在网页里跑 */
const LOOK = () => {
  const S = window.STORY, st = S.selectComponent('#diceStage'), all = (q) => [...document.querySelectorAll(q)], seen = (e) => { let o = 1; for (let p = e; p && p.id !== 'phone'; p = p.parentElement) { const c = getComputedStyle(p); if (c.visibility === 'hidden' || c.display === 'none') return 0; o *= +c.opacity } const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? o : 0 }, any = (q) => Math.max(0, ...all(q).map(seen))
  const scale = (e) => e.getBoundingClientRect().width / 390, s = st._s || {}, map = any('.rm.is-on'), book = any('.rp:not(.is-wait) .rp__scene:not(.is-off)'), end = all('.rs__end')[0], words = Math.max(any('.se__last.is-on'), any('.se__solo')), dice = any('.dz')
  const paper = end && map < .5 ? (/, 0\)$|transparent/.test(getComputedStyle(end).backgroundColor) ? 0 : seen(end) * (scale(end) > .05)) : 0
  const cover = map > .9 && !all('.rm.is-gone').length || book > .9, bad = []
  if (!cover && any('.was') > .02) bad.push('旧正文'); if (!cover && any('.new') > .02 && ['ending', 'map', 'passport'].includes(s.scene)) bad.push('结局那一章叠在底下')
  if (any('.rp:not(.is-wait) .rp__blank') > .02 && map < .9) bad.push('空页'); if (any('.rp:not(.is-wait) .rp__desk') > .02 && map < .9) bad.push('纯色的护照'); if (paper > .02) bad.push('纯色方块'); if (all('wx-view.rs__book:not(.rs__book--off)').some((e) => seen(e) > .02)) bad.push('空卡')
  const what = any('.rs__still') ? '静态画面' : map ? '路线图' : book ? '护照' : words > .02 ? '结局' : dice > .02 ? '骰子' : any('.new') > .02 ? '结局那一章' : '空'
  const m = st.selectComponent('#run-map'), p = st.selectComponent('#run-passport'), j = m && m._job, f = p && p._job && p._job.film
  return { t: Math.round(window.SHOT.vt.now()), scene: s.scene, step: s.step, what, bad, mt: j && j.film ? Math.round(j.t) : null, over: !!(j && j.over), place: f ? f.place : null, btn: p ? p.data.btn : '', took: !!any('.se__take.is-down'), push: end ? +scale(end).toFixed(3) : null, gl: [...document.querySelectorAll('canvas')].filter((c) => c.ctx && c.ctx.getExtension && c.width > 1).length }
}

async function open(browser, cfg) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: cfg.scale || 1 }), errs = [], said = [], step = cfg.frame || 16
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/^\[run-map\]|^\[run-passport\]/.test(m.text())) said.push(m.text()) })
  const page = html(cfg.xcx || X); let off = false
  await p.route(/^https?:/, (r) => { const u = decodeURIComponent(r.request().url()); if (/last\.html/.test(u)) return r.fulfill({ body: page, contentType: 'text/html; charset=utf-8' }); if (/^https:\/\/web\/fs\//.test(u)) { const f = u.slice('https://web/fs'.length).split('?')[0]; return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }) } if (off) return r.abort(); const pet = /\/peng\/(\w+)@/.exec(u); return pet || /pic\d/.test(u) ? r.fulfill({ body: !pet ? PIC : /idle|walkf|walkb/.test(pet[1]) ? TALL : WIDE, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }) : r.abort() })
  await p.addInitScript((c) => { window.CFG = c; const first = {}; window.LATE = (t) => { if (!c.pack || !/^run-(passport|map)$/.test(t)) return false; const now = window.SHOT.vt.now(); if (first[t] == null) { first[t] = now; window.SHOT.vt.setTimeout(() => window.STORY.selectComponent('#diceStage').setData({}), c.pack + 1) } return now - first[t] < c.pack }; ['drawArrays', 'drawElements'].forEach((k) => { const f = WebGLRenderingContext.prototype[k]; WebGLRenderingContext.prototype[k] = function (...a) { if (window.DRAW) f.apply(this, a) } }); const q = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...q, set(v) { if (/^https:/.test(v)) this.crossOrigin = 'anonymous'; q.set.call(this, v) } }); if (c.noMap) { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return /webgl/.test(t) && /run-map/.test(this.who) ? null : get.call(this, t, o) } } }, cfg)
  await p.goto('https://web/last.html'); await p.evaluate((o) => window.SHOT.open({ scene: '最后一掷', look: o.look, w: 390, h: 844 }), cfg)
  const rows = [], w = {
    p, errs, said, rows, dir: '',
    run: (ms, f = step) => p.evaluate(([m, s]) => window.SHOT.vt.adv(m, s), [ms, f]), look: () => p.evaluate(LOOK), call: (k) => p.evaluate((n) => window.STORY[n](), k),
    /** 往前 ms，每 100 毫秒看一眼 */
    async watch(ms, until) { for (let t = 0; t < ms; t += 100) { await w.run(100); const r = await w.look(); rows.push(r); if (w.dir) await p.screenshot({ path: path.join(w.dir, String(r.t).padStart(6, '0') + '.png') }); if (until && until(r)) return r } return until ? null : rows[rows.length - 1] },
    async tap(x = 195, y) { if (y == null) y = await p.evaluate(() => { const e = document.querySelector('.se__take'); if (e && !window.TAKE) { const r = e.getBoundingClientRect(); window.TAKE = r.top + r.height / 2 } return window.TAKE }); await p.evaluate(([a, b]) => window.SHOT.live.step({ tap: [a, b] }), [x, y]) },
    async offline() { off = true; await p.evaluate(() => { window.OFF = true }) }, close: () => p.close(),
  }
  await p.evaluate(() => { window.LOG = {}; window.STORY.begin() }); await w.run(600)
  return w
}
const rows = (w, r) => w.rows.push(r)
/** 掷出最后一颗，一直到结局那一屏的字开始出 */
async function toEnd(w) {
  if (w.dir) await w.p.evaluate(() => { window.DRAW = 1 })   // 不出图就不真画：看的是屏上挂着什么，云端软件画一格要几百毫秒
  await w.call('roll'); await w.run(2600, 50); await w.call('cast'); if (!w.dir) await w.run(3000, 50); if (!await w.watch(20000, (r) => r.scene !== 'duel')) throw new Error('骰子没收：' + JSON.stringify(await w.look()))
  w.left = w.rows[w.rows.length - 1].t
  for (let i = 0; i < 900; i += 1) { const r = await w.look(); if (i % 6 === 0) rows(w, r); if (r.scene === 'ending' && r.step === 'last') return r; await w.run(16, 16) }
  return null
}
/** 连着一样的并成一段 */
const line = (rows) => rows.reduce((a, r) => { const k = r.what + (r.bad.length ? '（' + r.bad.join('、') + '）' : ''), l = a[a.length - 1]; if (l && l.k === k) l.ms += 100; else a.push({ k, ms: 100 }); return a }, []).map((q) => q.k + ' ' + q.ms).join(' → ')
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
module.exports = { open, toEnd, line, launch, has: !!chromium, X, html }
