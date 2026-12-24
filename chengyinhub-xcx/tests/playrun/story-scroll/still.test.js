'use strict'
// 每一种图 × 每一种滑法：手停 0.6 秒以后一定是满的，中间不倒退、不跳。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { stage, H, FH, DIR } = require('./rig.js')
const M = require(path.join(DIR, 'model.js')), D = require(path.join(DIR, 'draw.js'))
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], KIND = { 章首图: { h: 292 }, 站的配图: { h: 292 }, 正文里的图: { h: 520, fit: true }, 正文里的矮图: { h: 90, fit: true }, 前几章的图: { h: 230, fit: true } }
const Y = 1600, at = (r) => Y - r * H   // 图的上沿到屏高 r
const WAY = {
  慢滑: (S) => S.scroll(at(0.66), 1600),
  快滑: (S) => S.scroll(at(0.7), 90),
  快滑过头: (S) => S.scroll(at(0.1), 120),
  刚开始揭就停: (S) => S.scroll(at(0.82), 500),
  揭到一半停手: (S) => S.scroll(at(0.62), 700),
  来回: (S) => { S.scroll(at(0.6), 300); S.scroll(at(0.9), 200); S.scroll(at(0.64), 200); S.scroll(at(0.8), 160) },
  揭到一半停一下又动: (S) => { S.scroll(at(0.7), 300); S.go(320); S.scroll(at(0.68), 64) },
  滑出去再回来: (S) => { S.scroll(at(0.7), 300); S.scroll(at(2.4), 200); S.go(400); S.scroll(at(0.75), 200) },
  正文在上面加高了没人说: (S) => { S.scroll(at(0.7), 300); S.go(100); S.shift(-60); S.scroll(at(0.72), 64) },
}
for (const sky of [false, true]) for (const look of LOOKS) test(`${sky ? 'Skyline' : 'WebView'} ${look}：停手 0.6 秒以后都是满的`, () => {
  for (const [kind, o] of Object.entries(KIND)) for (const [way, go] of Object.entries(WAY)) {
    const S = stage([{ y0: Y, ...o }], { sky, look }), P = S.pics[0]
    assert.equal(P.c.data.open, false, kind + way + '：还没到就露了'); go(S); S.go(600)
    const top = Y - S.top; if (way === '刚开始揭就停' || top < 0.84 * H) assert.equal(P.c.data.open, true, `${kind}，${way}：停在半张`)
  }
})
test('滚到最底：图短、上沿还没到 84% 那条线，也合完', () => {
  for (const sky of [false, true]) { const S = stage([{ y0: Y, h: 90, fit: true }], { sky }); S.scroll(at(0.88), 300); assert.equal(S.pics[0].c.data.open, false); S.go(600); assert.equal(S.pics[0].c.data.open, true); const T = stage([{ y0: Y, h: 292 }], { sky }); T.scroll(at(0.9), 300); T.go(3000); assert.equal(T.pics[0].c.data.open, false, '还没到、底下还有的不抢先') }
})
test('停 0.2 秒才算停；一直在动就一直跟手，不自己跑', () => {
  for (const sky of [false, true]) {
    const S = stage([{ y0: Y }], { sky }), P = S.pics[0]; S.scroll(at(0.7), 300); const half = P.last; S.go(176); assert.equal(P.last, half, '0.2 秒以前不动'); S.go(120); assert.notEqual(P.last, half); assert.equal(P.c.data.open, false); S.go(304); assert.equal(P.c.data.open, true)
    const T = stage([{ y0: Y }], { sky }); for (let i = 0; i < 80; i += 1) T.scroll(at(0.7 - i * 0.001), 16); assert.equal(T.pics[0].c.data.open, false); const p = 1 - (+/(-?[\d.]+)px/.exec(T.pics[0].last)[1]) / FH; assert.ok(Number.isFinite(p))
  }
})
test('合到一半手又动了：接着跟手，不倒退、不跳', () => {
  const S = stage([{ y0: Y }], { sky: true }), g = () => S.pics[0].c._g.p.value; S.scroll(at(0.7), 300); S.go(350); const p = g(); assert.ok(p > 0.45 && p < 0.99); S.scroll(at(0.71), 48); assert.ok(Math.abs(g() - p) < 0.08, '停在合到的地方'); S.scroll(at(0.5), 600); assert.ok(Math.abs(g() - Math.max(p, M.reveal(0.5 * H, H))) < 0.08)
})
test('揭过的不盖回去：来回、卸图再装、拆了再建、看过的再进，都一直是满的', () => {
  for (const sky of [false, true]) {
    const S = stage([{ y0: Y }], { sky }), P = S.pics[0]; S.scroll(at(0.6), 300); S.go(600); assert.equal(P.c.data.open, true); const n = S.writes
    for (let i = 0; i < 6; i += 1) S.scroll(at(i % 2 ? 1.6 : 0.2), 120); P.c.set({ off: true }); assert.equal(P.c.data.src, ''); assert.equal(P.c.data.open, true); S.scroll(at(3), 200); P.c.set({ off: false }); S.scroll(at(0.8), 200); assert.equal(P.c.data.open, true); assert.equal(S.writes, n, '一次都不重画')
    S.drop(P); const Q = S.add({ y0: Y, seen: true }); assert.equal(Q.c.data.open, true); S.go(600); assert.equal(Q.c.data.open, true); assert.equal(S.writes, n)
  }
})
test('换章：上一章看过的满着，新一章的从头揭，停手照样合完', () => {
  for (const sky of [false, true]) { const S = stage([{ y0: 200, seen: true, fit: true }, { y0: Y }], { sky }); assert.equal(S.pics[0].c.data.open, true); assert.equal(S.pics[1].c.data.open, false); S.scroll(at(0.75), 400); S.go(600); assert.equal(S.pics[1].c.data.open, true) }
})
test('一进来图就在屏里：不停在半张', () => { for (const sky of [false, true]) { const S = stage([{ y0: 0.64 * H }], { sky }); S.go(600); assert.equal(S.pics[0].c.data.open, true) } })
test('取图失败：窗收掉、框不占地方；换原图再取，还是跟着手揭', () => {
  for (const sky of [false, true]) {
    const S = stage([{ y0: Y, fit: true, load: false }], { sky }), c = S.pics[0].c; S.scroll(at(0.95), 200); c.onError(); assert.equal(c.data.fail, true); assert.equal(c.data.box, ''); assert.equal(c.data.open, true)
    assert.match(fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8'), /\.sp--fail \{ padding-bottom: 0; \}/)
    c.set({ data: Object.assign({}, c.data.data, { src: 'raw.jpg' }) }); assert.equal(c.data.fail, false); assert.equal(c.data.open, false); c.onLoad({ detail: { width: 100, height: 60 } }); S.scroll(at(0.7), 200); S.go(600); assert.equal(c.data.open, true)
  }
})
test('减弱动态：一直是满的，一次都不动', () => { for (const sky of [false, true]) { const S = stage([{ y0: Y }, { y0: Y + 400, fit: true }], { sky, reduced: true }); S.scroll(at(0.6), 400); S.go(600); assert.ok(S.pics.every((p) => p.c.data.open)); assert.equal(S.writes, 0) } })
test('一屏好多张：同时在动的最多两张，停手以后全满', () => {
  for (const sky of [false, true]) for (const h of [60, 110, 180, 292]) {
    const S = stage(Array.from({ length: 12 }, (_, i) => ({ y0: Y + i * (h + 20), h, fit: true })), { sky }); let most = 0
    for (let t = 0; t < 160; t += 1) { S.scroll(S.top + 14, 16); most = Math.max(most, S.moving()) } for (let i = 0; i < 40; i += 1) { S.go(16); most = Math.max(most, S.moving()) }
    assert.ok(most >= 1 && most <= 2, `高 ${h}：同时 ${most} 张`); S.pics.forEach((p) => { const y = p.y0 - S.top; if (y < 0.84 * H) assert.equal(p.c.data.open, true) })
  }
})
test('看不见的停下：离屏以后一笔不写，Skyline 的跟滚也收掉，回来接着原来的进度', () => {
  const S = stage([{ y0: Y }], { sky: true }), P = S.pics[0]; S.scroll(at(0.75), 200); const p = P.c._g.p.value; S.scroll(0, 100); assert.equal(Object.keys(P.live).length, 0); const n = S.writes; S.go(800); assert.equal(S.writes, n); S.scroll(at(0.9), 100); assert.ok(P.c._g.p.value >= p)
  const w = stage([{ y0: Y }]); w.scroll(at(0.75), 200); w.scroll(0, 100); w.go(32); assert.equal(w.raf.length, 0)
})
test('正文里的图：图和框一样大，不裁、不错动；章首图还是 132% 高', () => {
  for (const l of LOOKS) for (const fit of [true, false]) D.wins(l, fit).forEach((w) => {
    const k = D.edge(l), n = k === 'slat' ? 9 : 1, H1 = k === 'slat' ? 1 : 1 + M.BAND[k], top = +/top:(?:calc\()?(-?[\d.]+)%/.exec(w.c)[1] / 100 * H1, tall = +/height:(?:calc\()?([\d.]+)%/.exec(w.c)[1] / 100 * H1
    assert.ok(Math.abs(tall - n * (fit ? 1 : 1.32)) < 1e-3); assert.ok(Math.abs(top + (n - 1 - w.i) + (fit ? 0 : 0.16 * n)) < 1e-3)
  })
  const S = stage([{ y0: Y, fit: true }]); let hung = 0; S.host.animate = () => { hung += 1 }; S.scroll(at(0.6), 300); S.go(600); assert.equal(hung, 0); assert.match(S.pics[0].c.data.box, /^padding-bottom:60%;$/)
  const css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8'); assert.match(css, /\.sp--fit \{[^}]*mask-image: none/); assert.match(css, /\.sp--fit \.sp__im \{ top: 0; height: 100%; \}/)
})
test('停手那一段三份式子一样：model、wxs；0.56 秒正好满', () => {
  const m = { exports: {} }; new Function('module', 'getDate', fs.readFileSync(path.join(DIR, 'reveal.wxs'), 'utf8'))(m, () => ({ getTime: () => 0 }))
  for (let p = 0; p <= 1; p += 0.1) for (let ms = 0; ms < 700; ms += 20) assert.equal(m.exports.rest(p, ms), M.rest(p, ms)); assert.equal(M.rest(0.3, 200), 0.3); assert.equal(M.rest(0.3, 560), 1)
  for (const y of [-300, 100, 650, 760, 900]) for (const p of [0, 0.4]) for (const h of [90, 300]) assert.equal(m.exports.due(p, y, h, H), M.due(p, y, h, H))
})
test('合完那一下不跳：挪着的那一层自己不带会变的样式，露出来只改里面的图', () => { const w = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8'); assert.match(w, /<view class="sp__im" aria-hidden="true"><image [^>]*style="\{\{open \? '' : 'opacity:0'\}\}"/) })
