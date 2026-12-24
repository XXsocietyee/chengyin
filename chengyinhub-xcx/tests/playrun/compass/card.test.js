'use strict'
// 卡自己：两份走动对得上、弹簧停得下来、按钮、真页面里没开掷骰时一个字段都不多。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), C = path.join(X, 'pages/playrun/components/story-next')
const { open, sleep } = require('../story-page/kit.js'), { component } = require('../story-page/mount.js')
const M = require(path.join(C, 'move.js')), wxs = { exports: {} }; new Function('module', 'exports', fs.readFileSync(path.join(C, 'move.wxs'), 'utf8'))(wxs, wxs.exports)
const NEXT = { id: 1, name: '没有签的那一件', s: 'far', min: 2, needle: 40, map: true, x: 16, y: 100, w: 390, mode: 'dial', seat: null, top: 0, going: '', back: false, off: false }
const card = (d, reduced) => { const c = component(path.join(C, 'index'), { show: true, look: 'paper', pal: 'default', reduced: !!reduced, data: Object.assign({}, NEXT, d) }); c.up(); return c }
const says = (c) => c.sent.filter((x) => x[0] === 'act' && x[1].type !== 'next-set').map((x) => x[1].type)

test('普通页面和 Skyline 的样子逐点一样', () => {
  for (const z of [{ w: 358, h: 88, ds: 60, pad: 13, rad: 3, two: false, thin: false }, { w: 288, h: 116, ds: 52, pad: 10, rad: 26, two: true, thin: true }]) for (let i = 0; i <= 40; i += 1) { const k = i / 36, a = [16, 100 + 52 * k, 62 + (z.w - 46) * k, 146 + (z.h + 6) * k, z]; assert.deepEqual(wxs.exports.lay(...a), M.lay(...a)) }
  for (const [a, b] of [[10, 350], [350, 10], [-170, 170], [0, 180]]) assert.equal(wxs.exports.near(a, b), M.near(a, b))
})
/* 一帧一帧走，记下每个节点的样式 */
function film(p, frames) {
  const st = p.st || {}, css = {}, q = [], own = { selectComponent: (s) => ({ setStyle: (o) => { css[s] = Object.assign(css[s] || {}, o) } }), requestAnimationFrame: (f) => q.push(f) }, real = Date.now; let t = 1000; Date.now = () => t
  try { p.goes.forEach((g) => wxs.exports.go(g, null, own, { getState: () => st })); let n = 0; const at = []; while (q.length && n < frames) { t += 16; q.shift()(); at.push(parseFloat(css['.nc'].width)); n += 1 } return { css, n, st, at } } finally { Date.now = real }
}
test('长出来：0.1 秒内动了，停稳以后不再要下一帧；到头正好是卡的大小', () => {
  const z = { w: 358, h: 88, ds: 60, pad: 13, rad: 3, two: false, thin: false }, at = (mode) => M.goal({ mode, x: 16, y: 100, w: 358, h: 88, seat: null }), f = film({ goes: [{ z, to: at('dial'), P: null, turn: 40, swing: false }, { z, to: at('open'), P: M.OPEN, turn: 40, push: 260 }] }, 400)
  assert.ok(f.at[6] > 50, '100 毫秒还没动'); assert.ok(f.n < 200, '停不下来'); assert.equal(f.st.on, false); assert.equal(f.css['.nc'].width, '358.00px'); assert.equal(f.css['.nc'].transform, 'translate(16.00px,152.00px)'); assert.ok(f.css['.nc__a'].opacity > 0.999)
})
test('减弱动态：直接到位，不带弹簧', () => { const c = card({}, true); c.setData({ data: Object.assign({}, NEXT, { mode: 'open' }) }); assert.equal(c.data.go.P, null); assert.equal(c.data.go.swing, false); const d = card(); d.setData({ data: Object.assign({}, NEXT, { mode: 'open' }) }); assert.deepEqual(d.data.go.P, M.OPEN) })
test('没定位：针不转；换了状态、没换地方不重走', () => { const c = card({ s: 'noloc', needle: null, min: 0 }); assert.equal(c.data.go.turn, null); const n = c.data.go.n; c.setData({ data: Object.assign({}, NEXT, { s: 'noloc', needle: null, min: 0, going: 'wait' }) }); assert.equal(c.data.go.n, n); assert.equal(c.data.m.going, 'wait') })
test('从正文里收回：把已经滑走的那一截带上，不跳', () => { const c = card({ mode: 'end', seat: { x: 16, y: 500, s: 900, max: 1100 } }); c.setData({ data: Object.assign({}, NEXT, { top: 860 }) }); assert.equal(c.data.go.shift, 40); assert.equal(c.data.go.roll, 0) })
test('按钮：远叫去这里，到了和我到了都叫 here；收着的时候按钮不算，罗盘展开；到了整张都能点', () => {
  let c = card(); c.go(); c.here(); assert.deepEqual(says(c), []); c.face(); assert.deepEqual(says(c), ['next-dial'])
  c = card({ mode: 'open' }); c.card(); c.go(); assert.deepEqual(says(c), ['next-go']); c = card({ mode: 'open', s: 'near' }); c.card(); c.face(); c.here(); assert.deepEqual(says(c), ['next-here', 'next-here', 'next-here'])
  c = card({ mode: 'open', s: 'noloc' }); c.here(); assert.deepEqual(says(c), ['next-here']); c = card({ mode: 'open', off: true }); c.go(); assert.deepEqual(says(c), [])
})
test('字都不小于 13，没有 fixed、clip-path、currentColor、混合模式；弹性盒都写了方向', () => {
  const css = fs.readFileSync(path.join(C, 'index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), wx = fs.readFileSync(path.join(C, 'move.wxs'), 'utf8'); for (const m of css.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(+m[1] >= 13)
  assert.ok(!/fixed|clip-path|currentColor|blend-mode|mask/.test(css)); for (const m of css.matchAll(/\{[^}]*display: flex[^}]*\}/g)) assert.match(m[0], /flex-direction/); assert.ok(!/0x/i.test(wx))
})
test('真页面，没开掷骰：dice 一个字段都不多，罗盘还是原来那一下', async (t) => {
  const w = await open({ dice: false, topic: 9 }); t.after(() => w.close()); await w.enter(); await w.until(() => w.page.data.chapterFull, '故事'); await sleep(300)
  assert.deepEqual(w.page.data.dice, { on: false }); assert.ok(!w.page._next); w.page.onNavTap(); assert.equal(w.page.data.mapPopup.show, true)
})
test('真页面，开了掷骰：读到正文自己出一次；goStop 接住', async (t) => {
  const w = await open({ rolls: [15], body: (d) => d.nodes.forEach((n, i) => { n.lat = 31.2 + i / 500; n.lng = 121.4; n.address = '样例' }) }); t.after(() => w.close()); const p = w.page; await w.enter()
  await w.tap('run-duel'); await w.until(() => w.run.start, '掷出'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points')
  await w.until(() => p.data.order === 'read' && p.data.dice.next, '卡挂上', 9000); assert.equal(p.data.dice.next.s, 'noloc'); assert.equal(p.data.dice.seatH, 108)
  await w.until(() => p.data.dice.next.mode === 'open', '自己出来', 9000); const got = []; p.goStop = (id) => { got.push(id); return true }; p.onDiceNext({ detail: { type: 'next-here' } }); assert.deepEqual(got, [p.data.nextNode.nodeId])
})

test('Skyline：刚接上那一刻改的数画面收不到，也照样站在返回键下面；点开、收回都走得到', async () => {
  const now = global.wx, seen = {}; global.wx = { worklet: { shared: (value) => ({ value }), spring: (to) => to, withDelay: (_, v) => v, delay: (_, v) => v } }
  try {
    const c = { applyAnimatedStyle(sel, f) { seen[sel] = [f(), f] } }, s = M.sky(c), z = { w: 358, h: 88, ds: 60, pad: 13, rad: 3, two: false, thin: false }, to = (mode) => M.goal({ mode, x: 0, y: 0, w: 358, h: 88, seat: null })
    s.go({ z, to: to('dial'), turn: 90, push: 0, P: null }); assert.equal(seen['.nc'][0].transform, 'translate(0.00px,0.00px)'); assert.equal(seen['.nc'][0].width, '46.00px'); assert.equal(seen['.nc__pin'][0].transform, 'rotate(90.00deg)', '第一次就带着对的数')
    s.go({ z, to: to('open'), turn: null, push: 0, P: M.OPEN }); assert.equal(seen['.nc'][1]().width, '46.00px', '刚接上就改，先排着'); await new Promise((r) => setTimeout(r, 260)); assert.equal(seen['.nc'][1]().width, '358.00px')
    s.go({ z, to: to('dial'), turn: null, push: 0, P: M.SHUT }); assert.equal(seen['.nc'][1]().width, '46.00px')
    for (const k in seen) delete seen[k]; s.late(); assert.deepEqual(Object.keys(seen).sort(), ['.nc__art', '.nc__disc', '.nc__glass', '.nc__mid'], '图后到的那几层补接')
    for (const k in seen) delete seen[k]; M.sky(c).go({ z, to: to('dial'), turn: 0, push: 0, P: null }); assert.ok(seen['.nc'] && seen['.nc__dial'], '收起再来，换一个新的就全接上')
  } finally { global.wx = now }
  assert.match(require('node:fs').readFileSync(require.resolve('../../../pages/playrun/components/story-next/index.wxml'), 'utf8'), /class="nc-roll" style="left:\{\{m\.x\}\}px;top:\{\{m\.y\}\}px"/)
})
