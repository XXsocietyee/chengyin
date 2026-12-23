'use strict'
const test = require('node:test'), assert = require('node:assert')
const { layout, spread, MAX } = require('../engine/layout.js'), F = require('../engine/fields.js')
const { createGame } = require('../engine/game.js'), { rng } = require('../engine/sim.js'), { createShake, tiltOf } = require('../engine/sense.js')
const { RUN, reply } = require('../demo.js')

const SIZE = [[390, 844], [320, 568], [430, 932], [360, 800]]
/** 一局到撞满为止，返回模拟的秒数；每一格都查边界和非数 */
function play(run, size, seed, how, limit) {
  const job = F.job(run), lay = layout(size[0], size[1], 3, job), r = rng(seed * 7919 + 3), feed = createShake()
  let acted = 0; const g = createGame({ job, lay, seed, emit: (k, v) => { if (k === 'act') { assert.equal(v.type, 'heal'); acted++ } } }), b = g.sim.b
  let t = 0, hx = 195, ang = 0
  while (g.phase === 'play') {
    const ms = 12 + r() * 14; t += ms
    if (how === 'shake') { const on = Math.sin(t / 400) > -0.3; feed && g.shake(feed({ x: (on ? Math.sin(t / 45) * 2.2 : 0) + (r() - 0.5) * 0.4, y: 0.8 + (on ? Math.cos(t / 60) * 1.8 : 0), z: 0.5 }, t)) }
    if (how === 'tilt') { ang += (r() - 0.5) * 0.12; g.tilt(tiltOf({ gamma: Math.sin(t / 900 + ang) * 16, beta: 50 + Math.cos(t / 1300) * 14 })) }
    if (how === 'finger') { const p = t % 1400; if (p < 900) { hx = 195 + Math.sin(t / 70) * 120 * r(); if (!g.hand.on) g.down(hx, 400, t); else g.move(hx, 400 + r() * 60, t) } else if (g.hand.on) g.up(); if (r() < 0.004) { g.down(r() * 390, r() * 800, t); g.up() } }
    if (how === 'table') g.tilt(tiltOf({ gamma: 0.02 * r(), beta: 0.02 * r() }))
    g.tick(ms)
    assert.ok([b.x, b.y, b.vx, b.vy, b.r, b.sq].every(Number.isFinite), 'NaN ' + how + seed)
    assert.ok(b.x >= lay.X0 + lay.R - 1e-6 && b.x <= lay.X1 - lay.R + 1e-6 && b.y >= lay.Y0 + lay.R - 1e-6 && b.y <= lay.Y1 - lay.R + 1e-6, '出界 ' + how + seed)
    if (t / 1000 > limit) assert.fail(how + ' 种子 ' + seed + ' 屏 ' + size + ' 过了 ' + limit + ' 秒还没撞满，还差 ' + g.left)
  }
  assert.equal(acted, 1); assert.equal(g.left, 0)
  return t / 1000
}
const runs = [RUN.hp, RUN.sta, RUN.all, RUN.max]
for (const how of ['shake', 'tilt', 'finger', 'still', 'table']) {
  test('40 局 ' + how + '：全部撞满，不出界，没有非数', (c) => {
    const T = []; for (let i = 0; i < 40; i++) T.push(play(runs[i % 4], SIZE[(i >> 2) % 4], i + 1, how, how === 'still' || how === 'table' ? 60 : 180))
    T.sort((a, b) => a - b); c.diagnostic(how + ' 秒：最快 ' + T[0].toFixed(1) + ' 中间 ' + T[20].toFixed(1) + ' 最慢 ' + T[39].toFixed(1))
  })
}
test('同一个种子，两局一模一样', () => { assert.equal(play(RUN.hp, SIZE[0], 5, 'still', 60), play(RUN.hp, SIZE[0], 5, 'still', 60)) })
test('空心之间、空心和墙、空心和宠物之间，球都过得去；画布不超 1365', () => {
  for (const size of SIZE.concat([[375, 667], [412, 1000]])) for (let hp = 1; hp <= 5; hp++) for (let sta = 1; sta <= 5; sta++) for (const zero of [['hp'], ['sta'], ['hp', 'sta']]) {
    const l = layout(size[0], size[1], 3, F.job({ ...RUN.all, zero, stat: { hp: zero.includes('hp') ? 0 : 1, sta: 0 }, healTo: { hp, sta, hits: 3 } })), r = l.s * 9, at = JSON.stringify([size, hp, sta, zero])
    l.targets.forEach((p, i) => {
      assert.ok(p.x - r - l.X0 > 2 * l.R && l.X1 - p.x - r > 2 * l.R, '墙 ' + at); assert.ok(p.y - r - l.Y0 > 2 * l.R, '顶 ' + at)
      assert.ok(Math.hypot(p.x - l.pet.x, p.y - l.pet.y) - r - l.pet.r > 2 * l.R, '宠物 ' + at)
      l.targets.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) - 2 * r > 2 * l.R, '缝 ' + at + ' ' + (Math.hypot(p.x - q.x, p.y - q.y) - 2 * r)))
      assert.equal(l.slots[p.slot].k, p.k); assert.equal(l.slots[p.slot].on, false)
    })
    assert.ok(l.canvas.pw <= MAX && l.canvas.ph <= MAX)
  }
  assert.equal(spread(10).length, 10)
})

/** 不动手、撞到满 */
function full(o = {}) {
  const run = o.run || RUN.hp, job = F.job(run), log = [], g = createGame({ job, lay: layout(390, 844, 2, job), seed: 3, reduced: o.reduced, emit: (k, v) => log.push([k, v]) })
  const acts = (t) => log.filter((e) => e[0] === 'act' && (!t || e[1].type === t)).map((e) => e[1]), done = () => log.filter((e) => e[0] === 'done').length
  const wait = (ms) => { for (let i = 0; i < ms; i += 20) g.tick(20) }
  let n = 0; if (!o.stay) while (g.phase === 'play' && n++ < 4000) g.tick(20)
  return { g, log, acts, done, wait, run }
}
test('撞满只是演出：没回执不 done，回执到了才 done；同一份来两次只 done 一次', () => {
  const x = full(); assert.deepEqual(x.acts(), [{ type: 'heal', payload: { what: 'hp', seq: 0 } }]); x.wait(3000); assert.equal(x.done(), 0)
  const r = reply(x.run, x.acts()[0].payload); x.g.receipt(r); x.g.receipt(r); x.wait(2100); x.g.receipt(r); x.wait(9000); assert.equal(x.done(), 1); assert.equal(x.acts().length, 1)
})
test('断网：停在撞满，8 秒后能再点；再点用同一个 seq，服务器只补一次', () => {
  const x = full({ run: RUN.all }); x.wait(7900); assert.equal(x.g.phase, 'wait'); x.g.down(1, 1, 0); x.g.up(); assert.equal(x.acts('heal').length, 1, '等的时候点了不重发')
  x.wait(200); assert.equal(x.g.phase, 'retry'); assert.equal(x.acts('refresh').length, 1); assert.ok(x.g.sim.T.every((q) => q.gone)); assert.equal(x.done(), 0)
  x.g.up(); const h = x.acts('heal'); assert.equal(h.length, 2); assert.deepEqual(h[0], h[1]); assert.deepEqual(h[0].payload, { what: 'all', seq: 3 })
  const a = reply(x.run, h[0].payload), b = reply(a, h[1].payload); assert.deepEqual(a.stat, b.stat); assert.deepEqual(a.heals, { hp: 2, sta: 3 })
  x.g.receipt(b); x.wait(2100); assert.equal(x.done(), 1)
})
test('页面说没成（fail）：马上能再点；重读状态发现其实补上了，就直接收场', () => {
  const x = full(); x.g.fail(); assert.equal(x.g.phase, 'retry'); x.g.receipt(x.run); assert.equal(x.g.phase, 'retry'); x.g.receipt(reply(x.run, { what: 'hp', seq: 0 })); x.wait(2100); assert.equal(x.done(), 1); assert.equal(x.acts('heal').length, 1)
})
test('更旧的、别的局的回执不认；撞到一半别处已补好就收场', () => {
  const x = full({ run: RUN.sta }), ok = reply(x.run, { what: 'sta', seq: 0 }); x.g.receipt({ ...ok, stateVersion: 2 }); x.g.receipt({ ...ok, sessionId: 'x' }); assert.equal(x.g.phase, 'wait')
  const y = full({ stay: true }); y.wait(1000); y.g.receipt(reply(y.run, { what: 'hp', seq: 0 })); y.wait(2100); assert.equal(y.done(), 1); assert.equal(y.acts().length, 0)
})
test('两样都归零只补好一样，不算完', () => { const x = full({ run: RUN.all }); x.g.receipt({ ...x.run, stateVersion: 9, zero: ['sta'], heals: { hp: 2, sta: 2 }, stat: { hp: 2, sta: 0 } }); assert.equal(x.g.phase, 'wait') })
test('减弱动态：点几下和撞几下一样多，feel 照发；不点也走得完', () => {
  const x = full({ stay: true, reduced: true }); let n = 0; while (x.g.phase === 'play') { x.g.down(1, 1, 0); x.g.up(); n++ } assert.equal(n, 6)
  const f = x.log.filter((e) => e[0] === 'feel').map((e) => e[1]); assert.equal(f.filter((k) => k === 'hit' || k === 'heal').length, 6); assert.equal(f.filter((k) => k === 'gain').length, 2)
  x.g.receipt(reply(x.run, { what: 'hp', seq: 0 })); x.wait(900); assert.equal(x.done(), 1)
  const y = full({ reduced: true }); assert.equal(y.g.phase, 'wait')
})
test('一开场球自己先撞一下示范；五秒没动再来一次；一直在动就不示范', () => {
  const { createSim } = require('../engine/sim.js'), mk = () => { const at = [], s = createSim({ lay: layout(390, 844, 2, F.job(RUN.all)), hits: 6, seed: 4, on: (k) => { if (k === 'demo') at.push(s.now) } }); return [s, at] }
  const [a, x] = mk(); for (let i = 0; i < 1500; i++) a.advance(20)
  assert.ok(x[0] < 1300, '第一次 ' + x[0]); assert.ok(x.length >= 3); x.slice(1).forEach((t, i) => assert.ok(t - x[i] >= 5000))
  const [b, y] = mk(); for (let i = 0; i < 500; i++) { if (i % 20 === 0) b.push(i % 40 ? 300 : -300, -200); b.advance(20) } assert.equal(y.length, 0)
})
test('摇：手往右一带球往左；重力不算摇；倾斜 25 度到头', () => {
  const f = createShake(); f({ x: 0, y: 1, z: 0 }, 0); for (let t = 20; t < 400; t += 20) assert.equal(f({ x: 0, y: 1, z: 0 }, t).m, 0); assert.ok(f({ x: 1, y: 1, z: 0 }, 420).x < 0)
  assert.deepEqual(tiltOf({ gamma: 60, beta: 0 }), { x: 1, y: -1 }); assert.equal(tiltOf({ gamma: NaN, beta: 1 }), null)
})
test('一直在晃也不会绕着走撞不到：6 秒没撞到空着的，球自己偏过去，10 秒内一定撞到', () => {
  for (const [how, tilt] of [['慢晃', (t, i) => ({ gamma: Math.sin(t / 2600 + i) * 5, beta: 38 + Math.cos(t / 3100) * 6 })], ['转圈', (t, i) => ({ gamma: Math.sin(t / 700 + i) * 22, beta: 27 + Math.cos(t / 700 + i) * 22 })]]) for (let i = 0; i < 40; i++) {
    const job = F.job(runs[i % 4]), z = SIZE[(i >> 2) % 4], g = createGame({ job, lay: layout(z[0], z[1], 3, job), seed: i + 1, emit() {} })
    let t = 0, last = 0, n = 0; while (g.phase === 'play') { t += 18; g.tilt(tiltOf(tilt(t, i))); g.tick(18); const m = g.sim.T.reduce((a, q) => a + q.n, 0); if (m !== n) { n = m; last = t } assert.ok(t - last < 10000, how + ' 第 ' + i + ' 局 ' + t) }
  }
})
