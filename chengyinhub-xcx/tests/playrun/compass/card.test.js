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
  assert.ok(f.at[6] > 50, '100 毫秒还没动'); assert.ok(f.n < 200, '停不下来'); assert.equal(f.st.on, false); assert.equal(f.css['.nc'].width, '358.00px'); assert.equal(f.css['.nc'].transform, 'translate(16.00px,166.00px)'); assert.ok(f.css['.nc__a'].opacity > 0.999)
})
test('减弱动态：直接到位，不带弹簧', () => { const c = card({}, true); c.setData({ data: Object.assign({}, NEXT, { mode: 'open' }) }); assert.equal(c.data.go.P, null); assert.equal(c.data.go.swing, false); const d = card(); d.setData({ data: Object.assign({}, NEXT, { mode: 'open' }) }); assert.deepEqual(d.data.go.P, M.OPEN) })
test('没定位：针不转；换了状态、没换地方不重走', () => { const c = card({ s: 'noloc', needle: null, min: 0 }); assert.equal(c.data.go.turn, null); const n = c.data.go.n; c.setData({ data: Object.assign({}, NEXT, { s: 'noloc', needle: null, min: 0, going: 'wait' }) }); assert.equal(c.data.go.n, n); assert.equal(c.data.m.going, 'wait') })
test('从正文里收回：把已经滑走的那一截带上，不跳', () => { const c = card({ mode: 'end', seat: { x: 16, y: 500, s: 900, max: 1100 } }); c.setData({ data: Object.assign({}, NEXT, { top: 860 }) }); assert.equal(c.data.go.shift, 40); assert.equal(c.data.go.roll, 0) })
test('按钮：远叫去这里，到了和我到了都叫 here；收着的时候按钮不算，罗盘展开；到了整张都能点', () => {
  let c = card(); c.go(); c.here(); assert.deepEqual(says(c), []); c.face(); assert.deepEqual(says(c), ['next-dial'])
  c = card({ mode: 'open' }); c.card(); c.go(); assert.deepEqual(says(c), ['next-go']); c = card({ mode: 'open', s: 'near' }); c.card(); c.face(); c.here(); assert.deepEqual(says(c), ['next-here', 'next-here', 'next-here'])
  c = card({ mode: 'open', s: 'noloc' }); c.here(); assert.deepEqual(says(c), ['next-here']); c = card({ mode: 'open', off: true }); c.go(); assert.deepEqual(says(c), [])
})
test('外面替手指说点在哪：按到哪颗说哪颗，空地不说，收着的时候不算', () => {
  const box = { '.nc__go': [100, 40, 90, 44], '.nc__me': [200, 40, 90, 44], '.nc__dial': [14, 20, 60, 60] }, make = (o) => { const c = card(Object.assign({ mode: 'end', s: 'noloc' }, o)); c.createSelectorQuery = () => { const q = []; return { select(s) { this.s = s; return this }, boundingClientRect() { const b = box[this.s]; q.push(b ? { left: b[0], top: b[1], width: b[2], height: b[3], right: b[0] + b[2], bottom: b[1] + b[3] } : null); return this }, exec(f) { f(q) } } }; return c }
  const at = (x, y, o) => { const c = make(o); c.hit(x, y); clearTimeout(c._p); return [says(c), c.data.press] }
  assert.deepEqual(at(240, 60), [['next-here'], 'me']); assert.deepEqual(at(140, 60), [['next-go'], 'go']); assert.deepEqual(at(40, 50), [['next-dial'], 'dial']); assert.deepEqual(at(320, 10), [[], '']); assert.deepEqual(at(240, 60, { off: true }), [[], ''])
  const lo = make(); lo.down(240, 60); clearTimeout(lo._p); assert.deepEqual([says(lo), lo.data.press], [[], 'me'], '按下去只变样，不说');
  assert.deepEqual(at(140, 60, { s: 'near' }), [['next-here'], 'go']); assert.deepEqual(at(30, 110, { mode: 'dial' }), [['next-dial'], 'dial'], '收着只有罗盘'); assert.deepEqual(at(320, 10, { s: 'near' }), [['next-here'], ''])
})
test('字都不小于 13，没有 fixed、clip-path、currentColor、混合模式；弹性盒都写了方向', () => {
  const css = fs.readFileSync(path.join(C, 'index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), wx = fs.readFileSync(path.join(C, 'move.wxs'), 'utf8'); for (const m of css.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(+m[1] >= 13)
  assert.ok(!/fixed|clip-path|currentColor|blend-mode|mask/.test(css)); for (const m of css.matchAll(/\{[^}]*display: flex[^}]*\}/g)) assert.match(m[0], /flex-direction/); assert.ok(!/0x/i.test(wx))
})
test('真页面，没开掷骰：dice 一个字段都不多，罗盘还是原来那一下', async (t) => {
  const w = await open({ dice: false, topic: 9 }); t.after(() => w.close()); await w.enter(); await w.until(() => w.page.data.chapterFull, '故事'); await sleep(300)
  assert.equal(w.page.data.dice.on, false); assert.deepEqual(Object.keys(w.page.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.ok(w.page._next); w.page.onNavTap(); await w.until(() => w.page.data.mapPopup.show, '导航卡')
})
for (const legacy of [false, true]) test(legacy ? '旧罗盘回退：读到正文自己出一次；goStop 接住' : '真页面：章首卡打开本站位置，罗盘不重复出现', async (t) => {
  const w = await open({ rolls: [15], body: (d) => d.nodes.forEach((n, i) => { n.latitude = 1 + i / 500; n.longitude = 2; n.address = '样例' }) }); t.after(() => w.close()); const p = w.page
  if (legacy) t.mock.method(require('../../../pages/play/utils/dice-lead.js'), 'active', () => false)
  if (legacy) p._leadLay = () => {}
  await w.enter()
  await w.tap('run-duel'); await w.until(() => w.run.start, '掷出'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points')
  if (!legacy) {
    await w.until(() => p.data.order === 'read' && p.data.dice.leads?.[p.data.chapter.id], '章首卡挂上', 9000)
    const m = p.data.dice.leads[p.data.chapter.id], n = p.data.nextNode
    assert.equal(m.id, n.nodeId); assert.ok(!p.data.dice.next)
    const got = []; wx.openLocation = ({ latitude, longitude, address }) => got.push([latitude, longitude, address])
    p.onDiceLead({ currentTarget: { dataset: { nodeid: m.id, ch: m.ch } } })
    assert.deepEqual(got, [[n.lat, n.lng, '样例']])
    return
  }
  await w.until(() => p.data.order === 'read' && p.data.dice.next, '卡挂上', 9000); assert.equal(p.data.dice.next.s, 'noloc'); assert.equal(p.data.dice.seatH, 108)
  await w.until(() => p.data.dice.next.mode === 'open', '自己出来', 9000); const got = []; p.goStop = (id) => { got.push(id); return true }; p.onDiceNext({ detail: { type: 'next-here' } }); assert.deepEqual(got, [p.data.nextNode.nodeId])
})

test('Skyline：终点直接写在节点上，不靠共享变量；展开、落下、收回宽高都到位，路上交给样式过渡', () => {
  const z = { w: 375, h: 108, ds: 60, pad: 13, rad: 9, two: true, thin: false }, to = (mode, seat) => M.goal({ mode, x: 0, y: 0, w: 375, h: 108, seat })
  const dial = M.pose(to('dial'), z, '', false); assert.match(dial.box, /translate\(0\.00px,0\.00px\);width:60\.00px;height:60\.00px;transition:none/); assert.match(dial.full, /^opacity:0;/); assert.match(dial.disc, /^opacity:1;/); assert.match(dial.mid, /^opacity:0;/)
  const open = M.pose(to('open'), z, 'open', true); assert.match(open.box, /translate\(0\.00px,66\.00px\);width:375\.00px;height:108\.00px;transition:transform 300ms .*width 320ms .*height 300ms/); assert.match(open.full, /^opacity:1;/); assert.match(open.acts, /^opacity:1;/); assert.match(open.words, /^opacity:1;/)
  const end = M.pose(to('end', { x: 0, y: 469 }), z, 'end', true); assert.match(end.box, /translate\(0\.00px,469\.00px\);width:375\.00px;height:108\.00px/); assert.match(end.mid, /^opacity:1;/)
  assert.match(M.pose(to('dial'), z, 'dial', true).box, /width:60\.00px;height:60\.00px;transition:transform/); assert.match(M.pin(90, false), /rotate\(90\.00deg\);transition:none/)
  const dir = require('node:path').dirname(require.resolve('../../../pages/playrun/components/story-next/index.wxml')), read = (n) => require('node:fs').readFileSync(dir + '/' + n, 'utf8')
  assert.match(read('index.wxml'), /class="nc-roll" style="left:\{\{m\.ox\}\}px;top:\{\{m\.oy\}\}px"/); assert.ok(!/applyAnimatedStyle|worklet/.test(read('index.js') + read('move.js')))
})
test('落好以后天上那张整个拿掉，不留透明的盖在正文那张上', () => { assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../pages/playrun/components/story-next/index.wxss'), 'utf8'), /\.is-gone \.nc-roll \{ display: none; \}/) })
