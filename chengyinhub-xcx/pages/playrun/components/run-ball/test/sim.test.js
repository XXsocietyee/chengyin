'use strict'
const test = require('node:test'), assert = require('node:assert')
const { fitScale } = require('../../../core/canvas.js'), { layout, spread } = require('../engine/layout.js'), F = require('../engine/fields.js')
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
    const T = []; for (let i = 0; i < 40; i++) T.push(play(runs[i % 4], SIZE[(i >> 2) % 4], i + 1, how, runs[i % 4] === RUN.max ? 300 : 120))
    T.sort((a, b) => a - b); c.diagnostic(how + ' 秒：最快 ' + T[0].toFixed(1) + ' 中间 ' + T[20].toFixed(1) + ' 最慢 ' + T[39].toFixed(1))
  })
}
test('同一个种子，两局一模一样', () => { assert.equal(play(RUN.hp, SIZE[0], 5, 'still', 60), play(RUN.hp, SIZE[0], 5, 'still', 60)) })
test('空心之间、空心和墙、空心和宠物之间，球都过得去；画布按统一的倍数', () => {
  for (const size of SIZE.concat([[375, 667], [412, 1000]])) for (let hp = 1; hp <= 5; hp++) for (let sta = 1; sta <= 5; sta++) for (const zero of [['hp'], ['sta'], ['hp', 'sta']]) {
    const l = layout(size[0], size[1], 3, F.job({ ...RUN.all, zero, stat: { hp: zero.includes('hp') ? 0 : 1, sta: 0 }, healTo: { hp, sta, hits: 3 } })), r = l.s * 9, at = JSON.stringify([size, hp, sta, zero])
    l.targets.forEach((p, i) => {
      assert.ok(p.x - r - l.X0 > 2 * l.R && l.X1 - p.x - r > 2 * l.R, '墙 ' + at); assert.ok(p.y - r - l.Y0 > 2 * l.R, '顶 ' + at)
      assert.ok(Math.hypot(p.x - l.pet.x, p.y - l.pet.y) - r - l.pet.r > 2 * l.R, '宠物 ' + at)
      l.targets.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) - 2 * r > 2 * l.R, '缝 ' + at + ' ' + (Math.hypot(p.x - q.x, p.y - q.y) - 2 * r)))
    })
    assert.ok(Math.abs(l.canvas.pw / l.canvas.width - fitScale(l.canvas.width, l.canvas.height, 3)) < .01 && Math.max(l.canvas.pw, l.canvas.ph) <= 4096)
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
  const x = full({ run: RUN.all }); x.wait(7100); assert.equal(x.g.phase, 'wait'); x.g.down(1, 1, 0); x.g.up(); assert.equal(x.acts('heal').length, 1, '等的时候点了不重发')
  x.wait(900); assert.equal(x.g.phase, 'retry'); assert.equal(x.acts('refresh').length, 1); assert.ok(x.g.sim.T.every((q) => q.gone)); assert.equal(x.done(), 0)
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
test('减弱动态：球照样玩，和平常同一条路、同样几下，只是不抖、不挪', () => {
  const job = F.job(RUN.hp), one = (reduced) => { const log = [], g = createGame({ job, lay: layout(390, 844, 2, job), seed: 3, reduced, emit: (k, v) => log.push([k, v]) }), path = []; g.down(195, 400, 0); for (let i = 1; g.phase === 'play' && i < 6000; i++) { g.move(195 + Math.sin(i / 5) * 90, 400 + Math.cos(i / 7) * 60, i * 16); g.tick(16); path.push(g.sim.b.x, g.sim.b.y) } return { g, log, path } }
  const a = one(false), b = one(true), f = (x) => x.log.filter((e) => e[0] === 'feel').map((e) => e[1]); assert.deepEqual(b.path, a.path); assert.deepEqual(f(b), f(a)); assert.equal(b.g.phase, 'wait')
})
test('手指按在球上就抓住：球跟着指尖走、浮在上面不被盖住；按着蹭空心只算一下，离开再撞才算下一下；松手甩出去', () => {
  const job = F.job(RUN.hp), log = [], lay = layout(390, 844, 2, job), g = createGame({ job, lay, seed: 3, emit: (k, v) => log.push([k, v]) }), b = g.sim.b
  let t = 0; const go = (ms) => { for (const e = t + ms; t < e; t += 16) g.tick(16) }, to = (x, y, n) => { const h = g.hand.at || [b.x, b.y]; for (let i = 1; i <= n; i++) { g.move(h[0] + (x - h[0]) * i / n, h[1] + (y - h[1]) * i / n, t); go(16) } g.hand.at = [x, y] }
  go(700); g.down(b.x + 20, b.y, t); assert.ok(g.hand.held); g.hand.at = [b.x + 20, b.y]
  to(200, 460, 14); go(300); assert.ok(Math.hypot(b.x - 200, b.y - 434) < 3, `${b.x} ${b.y}`); go(3000); assert.ok(Math.hypot(b.x - 200, b.y - 434) < 3, '握着不掉、宠物也踢不走')
  const q = g.sim.T.reduce((m, x) => (x.n < m.n ? x : m)), n = q.n; to(q.x, q.y + 26, 8); go(900); assert.equal(q.n, n + 1, '按着不动只算一下')
  to(200, 460, 10); go(200); to(q.x, q.y + 26, 8); go(300); assert.equal(q.n, n + 2)
  to(200, 460, 10); go(200); g.move(230, 440, t); go(16); g.move(275, 410, t); go(16); g.up(t); assert.ok(!g.hand.held); assert.ok(b.vx > 400 && b.vy < 0, `甩出去 ${b.vx} ${b.vy}`)
})
test('从别处划过来，碰到球就拨走；没碰到什么都不发生；划得再快也不穿过去', () => {
  const job = F.job(RUN.hp), g = createGame({ job, lay: layout(390, 844, 2, job), seed: 3, emit() {} }), b = g.sim.b; for (let i = 0; i < 60; i++) g.tick(16)
  g.down(b.x - 120, b.y - 90, 0); g.move(b.x + 120, b.y - 90, 30); assert.equal(g.sim.moved, false); g.up(40)
  g.down(b.x - 120, b.y, 1000); assert.ok(!g.hand.held); g.move(b.x + 120, b.y, 1030); assert.ok(g.sim.moved); assert.ok(b.vx > 900, b.vx); g.up(1040)
})
test('先撞满哪一颗，都飞到第一个还空着的格子；两样一起补各找各的', () => {
  for (const run of [RUN.hp, RUN.sta, RUN.all, { ...RUN.max, stat: { hp: 0, sta: 0, luck: 0 } }]) for (let seed = 1; seed < 20; seed++) {
    const job = F.job(run), lay = layout(390, 844, 2, job), g = createGame({ job, lay, seed, emit() {} }), seen = [], order = {}
    for (let i = 0; i < 20000 && g.phase === 'play'; i++) { g.tick(16); g.sim.T.forEach((q) => { if (q.full && !seen.includes(q)) { seen.push(q); (order[q.k] = order[q.k] || []).push(q.slot) } }) }
    Object.keys(order).forEach((k) => { const free = lay.slots.map((o, i) => (o.k === k && !o.on ? i : -1)).filter((i) => i >= 0); assert.deepEqual(order[k], free.slice(0, order[k].length)) }); assert.equal(seen.length, g.sim.T.length)
  }
})
test('撞够了就交：回执在心飞上去的路上到了，最后一颗落位那一下就「活过来了」；不提前', () => {
  const job = F.job(RUN.hp), log = []; let g; g = createGame({ job, lay: layout(390, 844, 2, job), seed: 3, emit: (k, v) => log.push([k, v, g && g.now]) }); const act = () => log.find((e) => e[0] === 'act'); while (!act()) g.tick(16)
  g.tick(200); g.receipt(reply(RUN.hp, act()[1].payload)); assert.equal(g.phase, 'play'); while (g.phase === 'play') g.tick(16); assert.equal(g.phase, 'cheer')
  const cheer = log.find((e) => e[0] === 'cue' && e[1].args[0] === 'cheer'), land = log.filter((e) => e[0] === 'feel' && e[1] === 'gain').pop(); assert.equal(cheer[2], land[2]); assert.ok(cheer[2] - act()[2] > 680 && cheer[2] - act()[2] < 800, cheer[2] - act()[2])
  const y = full({ stay: true }); while (!y.acts().length) y.g.tick(16); y.g.fail(); assert.equal(y.g.phase, 'play'); y.wait(1000); assert.equal(y.g.phase, 'retry', '心落位以后才说没连上'); assert.equal(y.acts('refresh').length, 1); y.g.up(); assert.equal(y.acts('heal').length, 2)
})
test('一开场球自己先撞一下示范（掉下来就撞上了的，那一下就算）；五秒没动再来一次；一共最多两次；动过就不示范', () => {
  const mk = (stir, from) => { const at = [], g = createGame({ job: F.job({ ...RUN.max }), lay: layout(390, 844, 2, F.job(RUN.max), { from }), seed: 4, emit() {} }), d = g.sim.demo; g.sim.demo = () => { const ok = d(); if (ok) at.push(g.now); return ok }; for (let i = 0; i < 1000 && g.phase === 'play'; i++) { if (stir && i % 20 === 0) g.sim.push(i % 40 ? 300 : -300, -200); g.tick(20) } return at }
  const y = mk(false, { x: 20, y: 816 }); assert.ok(y[0] >= 1000 && y[0] < 2700, '没撞上，马上示范；正被宠物踢着就等 1.5 秒 ' + y[0]); const x = mk(); assert.ok(x[0] >= 6000 && x[0] < 8000, '撞上过，五秒后再来 ' + x[0]); assert.equal(x.length, 1, '掉下来那一下也算一次'); assert.equal(y.length, 2); assert.ok(y[1] - y[0] >= 5000 && y[1] - y[0] < 10000)   // 正被踢着就晚一点，最多晚一两秒，不会整次丢掉
  assert.ok(mk(true).length <= 1)
})
test('球从 from 掉下来；没给就照原型从上边偏右；给到外面去也留在场地里，不瞬移', () => {
  const job = F.job(RUN.all), at = (from, z = [390, 844]) => layout(z[0], z[1], 2, job, { from }).start
  assert.deepEqual(at({ x: 100, y: 600 }), { x: 100, y: 600 }); assert.equal(at().x, 230); assert.ok(at().y < 230); assert.equal(at(undefined, [320, 568]).x, layout(320, 568, 2, job).w / 2 + 35); assert.ok(at({ x: NaN, y: 2 }).x === 230)
  for (const from of [{ x: 0, y: 0 }, { x: 390, y: 844 }, { x: 306, y: 280 }, { x: 194, y: 385 }, { x: 312, y: 752 }, { x: 82, y: 300 }]) {
    const lay = layout(390, 844, 2, job, { from }), g = createGame({ job, lay, seed: 2, emit() {} }), b = g.sim.b; let px = b.x, py = b.y
    for (let i = 0; i < 100; i++) { g.tick(16); const v = Math.hypot(b.vx, b.vy); assert.ok(Math.hypot(b.x - px, b.y - py) < Math.max(18, v * 0.03 + 14), JSON.stringify(from) + i + ' ' + Math.hypot(b.x - px, b.y - py)); px = b.x; py = b.y; assert.ok(b.x >= lay.X0 + lay.R && b.x <= lay.X1 - lay.R && b.y >= lay.Y0 + lay.R && b.y <= lay.Y1 - lay.R) }
  }
})
test('最后亮几颗只看服务器：给 4 颗就亮 4 颗，给 1 格就亮 1 格', () => {
  const x = full({ run: RUN.all }), r = reply(x.run, { what: 'all', seq: 3 }); r.stat = { hp: 4, sta: 1, luck: 0 }; x.g.receipt(r); const on = (k) => x.g.slots.filter((o, i) => o.on && layout(390, 844, 2, F.job(RUN.all)).slots[i].k === k).length
  assert.equal(on('hp'), 4); assert.equal(on('sta'), 1); assert.deepEqual(x.g.stat, r.stat)
})
test('空心不压在气泡上：每种屏、每样归零、每句话', () => {
  const { talkAt } = require('../engine/layout.js'), { SAY } = require('../engine/game.js'), { setBig } = require('../../../core/measure.js')
  for (const big of [1, 1.3]) for (const z of (setBig(big), SIZE)) for (const run of [RUN.hp, RUN.sta, RUN.all]) { const job = F.job(run), l = layout(z[0], z[1], 2, job); for (const t of [SAY[job.what][0], SAY[job.what][1], SAY.hand]) { const q = talkAt(l, t); assert.equal(q.rest, ''); assert.ok(q.lines.length <= 4 && q.size >= 13 && q.l * l.k >= 11.9); l.targets.forEach((p) => assert.ok(p.x + l.s * 9 < q.l || p.y + l.s * 9 < q.t, z + job.what + ' ' + (p.y + l.s * 9) + ' / ' + q.t)) } }
  setBig(1)
})
test('撞墙的震动：60 毫秒最多一次', () => {
  const at = [], job = F.job(RUN.max); let g; g = createGame({ job, lay: layout(390, 844, 2, job), seed: 9, emit: (k, v) => { if (k === 'feel' && v === 'wall') at.push(g.sim.now) } }); const r = rng(3)
  for (let i = 0; i < 3000 && g.phase === 'play'; i++) { g.sim.push((r() - 0.5) * 2600, (r() - 0.5) * 2600); g.tick(16) } assert.ok(at.length > 5, at.length); at.slice(1).forEach((t, i) => assert.ok(t - at[i] >= 60))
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

/* 记下画布上每一笔：贴图、描线、当时几成亮、放大多少 */
function pad() {
  const log = [], st = []; let a = 1, k = 1
  const g = new Proxy({}, { get: (q, n) => (n === 'globalAlpha' ? a : n === 'save' ? () => st.push([a, k]) : n === 'restore' ? () => { [a, k] = st.pop() } : n === 'setTransform' ? (x) => { k = x } : n === 'scale' ? (x) => { k *= x } : n === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...v) => { if (n === 'drawImage' || n === 'stroke') log.push([n, v[0], a, k]) }), set: (q, n, v) => { if (n === 'globalAlpha') a = v; return true } })
  return { log, g }
}
test('地上的心：四套都是同一颗实心，没点亮三成亮，撞到那一下整颗亮、胀一下；小图开场前画好，动的时候不再画', () => {
  const { createPainter } = require('../engine/draw.js'), { tone } = require('../engine/tone.js')
  for (const [look, pal] of [['stardust', 'default'], ['paper', 'yellow'], ['survival', 'default'], ['cyber', 'default']]) for (const run of [RUN.hp, RUN.sta]) {
    const job = F.job(run), lay = layout(390, 844, 3, job), { log, g: ctx } = pad(), made = [], g = createGame({ job, lay, seed: 3, emit() {} })
    const draw = createPainter({ ctx, lay, skin: tone(look, pal), marks: { bad: 2 }, makeCanvas: (width, height) => { const c = { width, height, getContext: () => pad().g }; made.push(c); return c } }), n = made.length, body = made[0]; assert.equal(n, tone(look, pal).light ? 3 : 4)
    const see = () => { log.length = 0; draw(g.view()); return log.filter((e) => e[1] === body) }
    while (!g.sim.T.some((q) => q.n)) { g.tick(16); if (g.now === 480) see().slice(0, 1).forEach((e) => assert.ok(e[2] <= 0.3)) }
    const hit = g.sim.T.findIndex((q) => q.n), l = see(), px = lay.canvas.pw / lay.w; assert.equal(l.length, job.parts[0].n); assert.ok(l[hit][2] > 0.85 && l[hit][3] > px * 1.1, '撞到那一下 ' + l[hit].slice(2) + ' ' + px + ' ' + g.now)
    if (l.length > 1) { const o = l[(hit + 1) % l.length]; assert.ok(o[2] <= 0.3 + 1e-9, '没点亮 ' + o[2]) }
    g.sim.rings.length = 0; assert.deepEqual(see() && log.filter((e) => e[0] === 'stroke' && !/survival|cyber/.test(look)), [], '有描边')
    for (let i = 0; i < 600; i++) { g.tick(16); draw(g.view()) } assert.equal(made.length, n, '动的时候又烘图'); draw.free(); assert.ok(made.every((c) => c.width === 1))
  }
})
test('顶上：一颗心加「HP 0/5」，两样并排，三种屏都放得下；撞满飞到那一颗上，数字跟着加', () => {
  for (const z of [[320, 568], [390, 844], [390, 867]]) for (const run of [RUN.hp, RUN.sta, RUN.all, RUN.max]) {
    const job = F.job(run), lay = layout(z[0], z[1], 3, job), log = [], g = createGame({ job, lay, seed: 5, emit: (k, v) => { if (k === 'have') log.push(v) } })
    lay.rows.forEach((r, i) => { assert.ok(r.left >= 8 && r.left + r.w <= z[0] - 8, z + ' ' + r.left); if (i) assert.ok(r.left >= lay.rows[i - 1].left + lay.rows[i - 1].w) }); assert.ok(lay.rows[0].top + 34 <= lay.Y0 * lay.k)
    while (g.phase === 'play') g.tick(16); assert.equal(log.length, lay.targets.length); const last = log[log.length - 1]; job.parts.forEach((p) => assert.equal(last[p.k], p.have + p.n))
  }
})
