'use strict'
/* 宠物模式里会动的东西（pet-brief/seven/41.md）。数照网页 play3d.js、props.js、hands.css。真组件装进假的小程序里走，假的钟。 */
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path')
const { XCX, RUN, LEG, open } = require('../fast/lib.js'), { createEnv } = require('../pet/lib/host.js')
const C = path.join(XCX, 'pages/playrun/components'), M = path.join(C, 'run-pet-mode'), read = (f) => fs.readFileSync(path.join(C, f), 'utf8')
const move = require(path.join(M, 'move.js')), kit = require(path.join(M, 'games/_kit.js')), G = require(path.join(M, 'games/index.js'))
test.before(() => G.load())
const span = (l) => Math.max(...l) - Math.min(...l), close = (a, b, d, m) => A.ok(Math.abs(a - b) <= d, `${m || ''} ${a} ≠ ${b}`)
const has = (x, c) => String((x.node('rm__part') || { at: {} }).at.class).split(/\s+/).includes(c)

/** 一样东西走 s 秒，每 16 毫秒取一次 */
function run(id, s, mv = () => ({}), still) { const m = move.create(), l = []; for (let t = 0; t < s; t += .016) { const q = mv(t); move.step(m, q, .016); l.push({ t, ...move.draw(id, m, q, { t, still, date: new Date(0) }) }) } return l }
const layer = (d, n) => d.layers.find((q) => q.pic.endsWith('-' + n)).rot || 0

test('L5-367 L5-377 L5-381：树冠、船身、套娃自己轻轻晃；减弱动态不动', () => {
  for (const [id, f, big, w] of [['tree', (d) => layer(d, 'crown'), .012, .9], ['boat', (d) => d.rot, .02, 1.1], ['doll', (d) => d.rot, .025, 1.3]]) {
    const l = run(id, 8); close(span(l.map(f)), big * 2, big * .02, id); l.forEach((d) => close(f(d), Math.sin(d.t * w) * big, 1e-6, id)); A.ok(run(id, 3, undefined, 1).every((d) => f(d) === 0), id + ' 减弱动态还在晃')
  }
})
test('L5-349：敲一下铜钟来回晃，慢慢停死；没敲不动', () => {
  const l = run('clock', 6, (t) => ({ hits: t > .1 ? 1 : 0 })), rot = l.map((d) => layer(d, 'bell')), top = (a, b) => Math.max(...rot.filter((_, i) => l[i].t >= a && l[i].t < b).map(Math.abs))
  A.equal(rot[0], 0); A.ok(top(.1, .9) > .3, '晃得太小'); A.ok(Math.min(...rot) < -.2 && Math.max(...rot) > .2, '只往一边'); A.ok(top(.8, 1.5) > top(1.5, 2.2) && top(1.5, 2.2) > top(2.2, 2.9), '没有慢慢小下去'); A.equal(top(4.5, 6), 0, '停不死')
  A.ok(run('clock', 1, (t) => ({ hits: t > .1 ? 1 : 0 }), 1).every((d) => layer(d, 'bell') === 0))
})
test('L5-502 L5-536 L5-381：说话的东西开口时左右摇、小跳，说完站住；只有字的那种也一样；减弱动态不动', () => {
  for (const [name, o, still] of [['doll', { thing: 'doll' }], ['字', { word: '剪刀' }], ['减弱', { thing: 'radio' }, true]]) {
    const g = G.get('ask'); let s = g.start({ w: 390, h: 844, seed: 1, reduced: still, leg: { play: 'ask', ...o, ask: { open: '你好呀，坐下来说说话。', items: [{ q: '一', say: '好。' }] } } })
    const on = [], off = []; for (let i = 0; i < 260; i++) { s = g.step(s, 16); const p = g.view(s).things.find((q) => q.id === 'prop'); if (s.t < s.talk) on.push(p); else if (s.talk && s.t > s.talk + 650) off.push(p) }
    A.ok(on.length > 60 && off.length > 10); const rot = on.map((p) => p.rot || 0), up = on.map((p) => p.lift)
    if (still) { A.equal(span(rot), 0); A.ok(span(up) < 1e-9); continue }
    close(Math.max(...rot), .045, .002, name); close(Math.min(...rot), -.045, .002, name); A.ok(span(up) * s.cam.pu * s.prop.z > .15, name + ' 没跳 ' + span(up)); A.ok(off.every((p) => !p.rot) && span(off.map((p) => p.lift)) < 1e-9, name + ' 说完还在动')
  }
})
/** 走在路上刨出零件，举起来 */
async function dug(reduced) {
  const e = createEnv({ root: XCX, step: 1 }), i = e.make('pages/playrun/components/run-pet-mode/index', { show: true, look: 'paper', reduced: !!reduced, run: RUN, data: { leg: { play: 'strike', thing: 'clock', part: 'hand', stop: 3, m: 300, m0: 300, carry: 'card' }, anchor: 1, art: { base: 'x' } } }), x = { e, i, s: i.self, drawn: [] }, tell = x.s.tell
  x.s.tell = function (m, a, ...r) { if (m === 'things') x.drawn = a; return tell.call(this, m, a, ...r) }
  await e.clock.wait(3000); i.props({ data: { leg: { ...x.s.data.data.leg, m: 100 }, anchor: 1, art: { base: 'x' } } }); for (let n = 0; n < 900 && !x.s.data.held; n++) await e.clock.tick(16); A.ok(x.s.data.held, '没刨出来'); await e.clock.wait(500); x.part = () => x.drawn.find((q) => q.id === 'part'); return x
}
test('L5-338：举着的零件慢慢转，收下时从那个角度接着转；减弱动态不转', async () => {
  const x = await dug(), l = []; for (let t = 0; t < 3000; t += 16) { await x.e.clock.tick(16); l.push([x.part().sx, x.s.k.now() - x.s.heldAt]) }
  A.ok(Math.min(...l.map((q) => q[0])) < -.9, '没转过去'); l.forEach(([sx, t]) => { const c = Math.cos(t / 900); if (Math.abs(c) > .2) close(sx, c, .05) }); const a = x.part().sx; x.s.take(); await x.e.clock.tick(33); close(x.part().sx, a, .5, '收下那一下跳了'); A.deepEqual(x.e.errors, [])
  const y = await dug(1), was = JSON.stringify(y.part()); await y.e.clock.wait(1000); A.equal(JSON.stringify(y.part()), was)
})
test('L5-264：到站那颗圆钮 1.5 秒跳一下，9 像素歪 -7 度再 4 像素歪 5 度；碰过就停；减弱动态不跳', async () => {
  const css = read('run-pet-mode/index.wxss'); for (const n of ['rmNow', 'rmNow2']) A.match(css, new RegExp('@keyframes ' + n + '\\{0%,30%,60%,100%\\{transform:none\\}15%\\{transform:translateY\\(-9px\\) rotate\\(-7deg\\)\\}42%\\{transform:translateY\\(-4px\\) rotate\\(5deg\\)\\}\\}'))
  A.match(css, /is-b1\{animation:rmNow 1\.5s ease-in-out 1\}/); A.match(css, /is-b2\{animation:rmNow2 1\.5s ease-in-out 1\}/)
  const x = await open('turn'), at = []; let was = x.s.data.beat; for (let t = 0; t < 9200; t += 16) { await x.tick(); if (x.s.data.beat !== was) { was = x.s.data.beat; at.push(t); A.ok(has(x, 'is-b' + was)) } } A.ok(at.length >= 6, '跳了 ' + at.length); at.slice(1).forEach((t, i) => close(t - at[i], 1500, 20))
  x.i.fire(x.node('rm__touch'), 'touchstart', { x: 20, y: 330 }); x.i.fire(x.node('rm__touch'), 'touchend', { x: 20, y: 330 }); await x.wait(50); was = x.s.data.beat; A.ok(has(x, 'is-rest') && !has(x, 'is-b1') && !has(x, 'is-b2')); await x.wait(4000); A.equal(x.s.data.beat, was)
  const y = await open('turn'); y.i.props({ reduced: true }); await y.wait(50); was = y.s.data.beat; await y.wait(4000); A.equal(y.s.data.beat, was)
})
test('L5-530：手里那张纸上下轻轻浮；减弱动态不动', () => {
  const g = G.get('toss'), at = (still) => { let s = g.start({ w: 390, h: 844, seed: 1, reduced: still, leg: { play: 'toss', thing: 'mailbox', carry: 'letter' } }), l = []; s = g.input(s, { type: 'down', x: 195, y: 700, t: 0 }); s = g.input(s, { type: 'cancel' }); for (let i = 0; i < 200; i++) { s = g.step(s, 16); const q = g.view(s).things.find((p) => p.id === 'i1'); l.push(require(path.join(M, 'cam.js')).box(s.cam, q).y) } return l }
  const l = at(false); A.ok(span(l) > 8 && span(l) < 20, '浮了 ' + span(l)); const s = at(true); A.ok(span(s) < 1e-6)
})
test('L5-475：被水滴砸到、水滴落地，溅的是水花；地面、星尘都看得见', async () => {
  const g = G.get('catch'); let s = g.start({ w: 390, h: 844, seed: 3, leg: { play: 'catch', thing: 'rail', carry: 'card', count: 20 } }), hit = 0, land = 0; s.touched = 1
  for (let i = 0; i < 4000 && !(hit && land) && !s.over; i++) { const b = s.its.find((q) => q.bad); s.tx = b && !hit ? b.x0 : 0; const was = s.fxi; s = g.step(s, 16); s.fx.filter((f) => f.i > was && f.k === 'puff').forEach((f) => { A.equal(f.v.wet, 1, '还是尘土'); if (f.v.n === 4) { hit++; A.ok(f.v.up > .9) } else land++ }) } A.ok(hit && land, `砸中 ${hit} 落地 ${land}`)
  for (const look of ['paper', 'stardust']) { const x = await open('catch', { look }), sc = x.s.selectComponent('#pet')._s; const { toLand } = require(path.join(C, 'run-ground/lens.js')); A.ok(toLand); A.match(read('run-ground/scene.js'), /WATER = '#7fb0dc'/); const v = sc.cam; A.ok(v); x.s.tell('puff', { x: 0, near: 1, n: 4, wet: 1 }); A.deepEqual(x.e.errors, []) }
})
test('L5-225：等回答是三个轮流跳的点，框照三个点的宽；减弱动态不跳', async () => {
  const x = await open(null, { road: 1 }), g = x.s.selectComponent('#pet'), id = x.s.data.asks[0].l.find((q) => q.id !== 'chat').id; x.s.ask({ currentTarget: { dataset: { id } } }); await x.tick(3)
  const dots = g.__i.find((n) => /rg__dot( |$)/.test(String(n.at.class || ''))); A.equal(dots.length, 3); A.equal(g.__i.find((n) => n.at.class === 'rg__line').length, 0); A.ok(parseFloat(/min-width:([\d.]+)/.exec(g.data.say)[1]) >= 21 + 10 + 32); await x.wait(700); A.equal(g.__i.find((n) => n.at.class === 'rg__dots').length, 0, '答了点还在')
  const css = read('run-ground/index.wxss'); A.match(css, /\.rg__dot \{[^}]*animation: rgDot 1s ease 4/); A.match(css, /is-b \{ animation: rgDot 1s ease \.15s 4/); A.match(css, /is-c \{ animation: rgDot 1s ease \.3s 4/); A.match(css, /\.rg--reduced \.rg__dot[^{]*\{ animation: none/); A.ok(!/infinite/.test(css))
})
test('L5-254：球扔出去按钮淡掉，节点还在、按不到；叼回来再出现', async () => {
  const x = await open(null, { road: 1 }), ball = () => x.node('rm__ball'), cls = () => String(ball().at.class); A.ok(!/is-gone/.test(cls())); x.s.throwBall(0, 1.1); await x.tick(2); A.ok(ball(), '一下没了'); A.match(cls(), /is-gone/); const n = x.s.data.ballDrag; x.s.dragDown({ currentTarget: { dataset: { k: 'ball' } }, touches: [{ clientX: 40, clientY: 700 }] }); A.ok(!x.s.drag); A.equal(x.s.data.ballDrag, n)
  for (let i = 0; i < 900 && x.s.data.ballOut; i++) await x.tick(); A.ok(!/is-gone/.test(cls())); A.match(read('run-pet-mode/index.wxss'), /\.rm__ball\.is-gone\{opacity:0;pointer-events:none;transition:opacity \.2s\}/); A.deepEqual(x.e.errors, [])
})
test('L5-198：气泡收的时候先淡 0.25 秒再拿走；淡着时又说就重新弹出来；减弱动态直接收；Skyline 不重复绑', async () => {
  for (const sky of [0, 1]) {
    const x = await open(null, { road: 1, sky }), g = x.s.selectComponent('#pet'); let ties = 0; const tie = g.applyAnimatedStyle; if (sky) g.applyAnimatedStyle = (...a) => { ties++; return tie(...a) }; await x.wait(6000); A.equal(g.data.line, '')
    const cls = () => String((g.__i.find((n) => /rg__say/.test(String(n.at.class || '')))[0] || { at: {} }).at.class); x.s.tell('say', '到了。', { ms: 600 }); await x.wait(100); const n = ties; x.s.tell('hush'); await x.wait(30); A.equal(g.data.line, '到了。', '一下没了'); A.match(cls(), /is-bye/)
    x.s.tell('say', '到了。', { ms: 600 }); A.equal(g.data.bye, false); A.match(cls(), /is-pre/); await x.wait(60); A.ok(!/is-bye|is-pre/.test(cls())); A.equal(ties, n, '同一个节点又绑了一次'); await x.wait(400); A.ok(g.data.line); await x.wait(200); A.match(cls(), /is-bye/); await x.wait(260); A.equal(g.data.line, ''); A.equal(g.data.bye, false); A.deepEqual(x.e.errors, [])
    x.i.props({ reduced: true }); await x.wait(50); x.s.tell('say', '到了。', { ms: 600 }); await x.wait(100); x.s.tell('hush'); A.equal(g.data.line, '')
  }
  A.match(read('run-ground/index.wxss'), /is-bye \{ opacity: 0; transition: opacity \.25s; \}/)
})
test('L5-314：减弱动态下手点地面，圆圈照画，画完就停；别处的圈照旧不画', async () => {
  const x = await open(null, { road: 1 }); x.i.props({ reduced: true }); await x.wait(500); const { s } = x, sc = s.selectComponent('#pet')._s, live = () => { let n = 0; const f = sc.frame; for (let i = 0; i < 1; i++) n += f() ? 1 : 0; return n }
  await x.wait(300); A.equal(live(), 0); let rings = 0; const h = sc.halo; sc.halo = (q) => { rings++; return h(q) }; s.tapGround({ x: 300, y: 560 }); A.equal(rings, 1); let n = 0; const f = sc.frame; sc.frame = () => { const r = f(); if (r) n++; return r }; await x.wait(560); A.ok(n > 20, '圆圈没画 ' + n); await x.wait(2500) /* 闻完了 */; n = 0; await x.wait(800); A.equal(n, 0, '停不下来')
  sc.halo({ x: 0, near: 1, big: 4 }); await x.wait(200); A.equal(n, 0)
})
