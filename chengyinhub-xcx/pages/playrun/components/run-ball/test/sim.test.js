'use strict'
const test = require('node:test'), assert = require('node:assert')
const { layout, talkAt } = require('../engine/layout.js'), F = require('../engine/fields.js'), { createGame, SAY } = require('../engine/game.js'), { createShake } = require('../engine/sense.js')
const { createHand, HAND } = require('./hand.js'), { RUN, reply } = require('../demo.js')
const SIZE = [[390, 844], [320, 568], [430, 932], [360, 800]]
/** 一局。how 是哪种摇法；step 每 20 毫秒；server 收到就回 */
function game(o = {}) {
  const run = o.run || RUN.hp, job = F.job(run, o.want), z = o.size || [390, 844], lay = layout(z[0], z[1], 3, job), log = [], feed = createShake(), hand = createHand(o.how, o.seed || 1); let t = 0, me = null
  const g = createGame({ job, lay, seed: o.seed || 1, reduced: o.reduced, kept: o.kept, emit: (k, v) => log.push([k, v, me ? me.now : 0]) }), x = {
    g, job, lay, log, run, acts: (n) => log.filter((e) => e[0] === 'act' && (!n || e[1].type === n)).map((e) => e[1]), of: (k) => log.filter((e) => e[0] === k).map((e) => e[1]),
    go(ms, dead) { for (const e = t + ms; t < e;) { t += 20; if (!dead) g.shake(feed(hand(t / 1000), t)); g.tick(20); const b = g.sim.b; assert.ok([b.x, b.y, b.vx, b.vy, b.r, b.sq].every(Number.isFinite)); assert.ok(b.x >= lay.X0 + lay.R - 1e-6 && b.x <= lay.X1 - lay.R + 1e-6 && b.y >= lay.Y0 + lay.R - 1e-6 && b.y <= lay.Y1 - lay.R + 1e-6, '出界') } return x },
    till(f, ms = 120000, dead) { for (const e = t + ms; t < e && !f(x);) x.go(20, dead); assert.ok(f(x), '没走到'); return x }, get t() { return t }
  }
  me = g; return x
}
for (const how of Object.keys(HAND)) test(how + '：每种摇法二十把，都能数完', (c) => {
  const T = []; for (let i = 0; i < 20; i++) { const x = game({ how, seed: i + 1, size: SIZE[i % 4], run: i % 2 ? RUN.sta : RUN.hp }).till((x) => x.g.left === 0); T.push(x.t / 1000); assert.equal(x.g.phase, 'fly') }
  T.sort((a, b) => a - b); c.diagnostic(`最快 ${T[0].toFixed(0)}、一半 ${T[10].toFixed(0)}、最慢 ${T[19].toFixed(0)} 秒`); assert.ok(T[10] >= 20 && T[10] <= 42, T.join()); assert.ok(T[19] <= 60, '超过 60 秒 ' + T.join())
})
test('放着不动 60 秒：一下不数，球停住，不交', () => { for (const size of SIZE) { const x = game({ how: '不动', size }).go(60000); assert.equal(x.g.left, 60); assert.equal(x.acts().length, 0); assert.deepEqual([x.g.sim.b.vx, x.g.sim.b.vy], [0, 0]); assert.equal(x.of('count').length, 0) } })
test('没有手指的入口：引擎里抓、甩、拨、点、倾斜都没有', () => { const { g } = game(); for (const k of ['down', 'move', 'up', 'tilt', 'hand', 'demo', 'cancel']) assert.equal(g[k], undefined, k); for (const k of ['push', 'fling', 'hold', 'kick', 'tilt']) assert.equal(g.sim[k], undefined, k) })
test('同一条边两次至少隔 120 毫秒（一格 20 毫秒，量出来最少 100），要离开再回来；碰到一颗抵两下，换个地方', () => {
  for (let seed = 1; seed < 9; seed++) {
    const x = game({ how: '用力摇', seed }), S = x.g.sim, at = [], seen = []; let n = S.left
    x.till(() => { if (S.left !== n) { at.push([S.now, n - S.left]); n = S.left } S.bits.forEach((q, i) => { const k = q.x + ',' + q.y; if (seen[i] && seen[i] !== k) assert.ok(Math.hypot(q.x - q.px, q.y - q.py) > 40, '没挪远'); seen[i] = k }); return x.g.left === 0 })
    assert.equal(at.reduce((a, q) => a + q[1], 0), 60); const one = at.filter((q) => q[1] === 1).map((q) => q[0]); one.slice(1).forEach((t, i) => assert.ok(t - one[i] >= 100, t - one[i])); assert.ok(at.some((q) => q[1] >= 2))
  }
})
test('小心不压大数字、「摇一摇手机」、气泡，也不压宠物', () => { for (const size of SIZE) for (let seed = 1; seed < 30; seed++) { const { g, lay: l } = game({ size, seed }); g.sim.bits.forEach((q) => { const b = talkAt(l, SAY.hp[0]), out = (x, y, w, h) => Math.abs(q.x - x) >= w / 2 + 20 || Math.abs(q.y - y) >= h / 2 + 20; assert.ok(out(l.num.x, l.num.y, 160, 100), '压数字'); assert.ok(out(l.num.x, l.how, 200 / l.k, 40 / l.k), '压小手机'); assert.ok(out((b.l + b.r) / 2, (b.t + b.b) / 2, b.r - b.l, b.b - b.t), '压气泡'); assert.ok(Math.hypot(q.x - l.pet.x, q.y - l.pet.y) > l.pet.r, '压宠物') }) } })
test('数到 0：交一次 {what, seq, ball:1}，球当场停住一点不动；回执到了补 1 点，欢呼，完', () => {
  for (const what of ['hp', 'sta']) {
    const run = RUN[what], x = game({ how: '平常摇', run }).till((x) => x.acts('heal').length > 0), h = x.acts('heal'); assert.deepEqual(h, [{ type: 'heal', payload: { what, seq: 0, ball: 1 } }]); const b = { ...x.g.sim.b }; x.go(3000); assert.equal(x.g.phase, 'wait'); assert.deepEqual([x.g.sim.b.x, x.g.sim.b.y], [b.x, b.y]); assert.equal(x.of('done').length, 0)
    const r = reply(run, h[0].payload); assert.equal(r.stat[what], 1); x.g.receipt(r); x.g.receipt(r); x.go(2100); assert.equal(x.of('done').length, 1); assert.equal(x.of('have').pop()[what], 1); assert.equal(x.acts('heal').length, 1); assert.deepEqual(reply(r, h[0].payload), r, '重复交不多补')
  }
})
test('数得再快，也等满服务器那 12 秒才交', () => { const x = game({ how: '用力摇', kept: 3 }).till((x) => x.g.left === 0, 9000); x.go(1000); assert.equal(x.acts('heal').length, 0); x.till((x) => x.acts('heal').length > 0, 14000); assert.ok(x.log.find((e) => e[0] === 'act')[2] >= 12500) })
test('回执在心飞上去的路上到了：落位那一下就欢呼，不提前', () => { const x = game({ how: '平常摇' }).till((x) => x.acts('heal').length > 0); x.g.receipt(reply(x.run, x.acts('heal')[0].payload)); assert.equal(x.g.phase, 'fly'); x.till((x) => x.g.phase !== 'fly', 1000); assert.equal(x.g.phase, 'cheer') })
test('没连上：半分钟以内自己再交，号不变；一直不好才出按钮，点了接着交', () => {
  const x = game({ how: '平常摇' }).till((x) => x.acts('heal').length > 0), t0 = x.t; x.g.fail(); x.go(1900); assert.equal(x.acts('heal').length, 1); x.go(200); assert.equal(x.acts('heal').length, 2)
  x.till((x) => x.g.phase === 'retry'); assert.ok(x.t - t0 >= 30000 && x.t - t0 < 45000, x.t - t0); assert.deepEqual(x.of('retry'), [true]); const n = x.acts('heal').length; x.go(20000); assert.equal(x.acts('heal').length, n, '等人点'); x.g.again(); x.g.again(); assert.equal(x.acts('heal').length, n + 1)
  new Set(x.acts('heal').map((a) => JSON.stringify(a))).forEach((s, i, all) => assert.equal(all.size, 1)); x.g.receipt(reply(x.run, x.acts('heal')[0].payload)); x.go(2100); assert.equal(x.of('done').length, 1)
})
test('手机一条读数都没有：说清楚，补 1 点放行；要弹隐私说明就多等', () => {
  const x = game().go(4400, true); assert.equal(x.acts().length, 0); x.go(3000, true); assert.ok(x.of('say').some((s) => s && s.text === SAY.none)); assert.deepEqual(x.acts('heal'), [{ type: 'heal', payload: { what: 'hp', seq: 0, ball: 2 } }]); x.g.receipt(reply(x.run, x.acts('heal')[0].payload)); x.go(2800, true); assert.equal(x.of('done').length, 1)
  const y = game(); y.g.slow = true; y.go(29000, true); assert.equal(y.acts().length, 0); y.go(4000, true); assert.equal(y.acts('heal')[0].payload.ball, 2); const z = game({ how: '不动' }).go(9000); assert.equal(z.g.numb, false, '收得到就不放行')
})
test('接着上次数：还剩几就从几开始；坏掉的数当没有', () => { assert.equal(game({ kept: 17 }).g.left, 17); for (const kept of [0, -3, NaN, null, 999]) assert.equal(game({ kept }).g.left, 60) })
test('还不认新玩法的后端：玩法一样，两样一起交，不带 ball；补几点它说了算', () => {
  assert.deepEqual(F.pay(F.job(RUN.old), true), { what: 'hp', seq: 0 }); const x = game({ how: '平常摇', run: RUN.oldAll }).till((x) => x.acts('heal').length > 0); assert.deepEqual(x.acts('heal')[0].payload, { what: 'all', seq: 3 }); x.go(700); x.g.receipt(reply(x.run, x.acts('heal')[0].payload)); x.go(100); assert.deepEqual(x.of('have').pop(), { hp: 2, sta: 3 })
})
test('两样都归零：新后端先 hp，点名体力就先体力', () => { assert.equal(F.job(RUN.all).what, 'hp'); assert.equal(F.job(RUN.all, 'sta').what, 'sta'); assert.equal(F.job(RUN.sta, 'hp').what, 'sta'); assert.equal(F.job(RUN.off), null) })
test('更旧的、别的局的回执不认；数到一半别处补好了就收场', () => {
  const x = game({ run: RUN.sta }).go(1000), ok = reply(x.run, { what: 'sta', seq: 0, ball: 1 }); x.g.receipt({ ...ok, stateVersion: 2 }); x.g.receipt({ ...ok, sessionId: 'x' }); assert.equal(x.g.phase, 'play'); x.g.receipt(ok); x.go(2100); assert.equal(x.of('done').length, 1); assert.equal(x.acts().length, 0)
})
test('手机自己震的那一下不算手摇：停手以后，震动推不动球', () => {
  const x = game({ how: '用力摇' }).go(4000), g = x.g, S = g.sim; let n = 0; for (let i = 0; i < 1500; i++) { const f = x.log.filter((e) => e[0] === 'feel').pop(), buzz = f && g.now - f[2] < 60; if (buzz) n++; g.shake({ ax: buzz ? 7 : 0, ay: 0, dt: 0.02 }); g.tick(20) } assert.ok(n > 0); assert.deepEqual([S.b.vx, S.b.vy], [0, 0])
})
test('「摇一摇手机」：1.5 秒出来，一摇就收，停手 3.5 秒再出来；减弱动态也一样', () => { for (const reduced of [false, true]) { const x = game({ reduced }).go(1400); assert.equal(x.of('how').length, 0); x.go(200); assert.deepEqual(x.of('how'), [true]); const y = game({ how: '平常摇', reduced }).go(2400); assert.notEqual(y.of('how').pop(), true) } })
test('小手机 2.9 秒摇一趟，不摇就一直示范；一摇就停；减弱动态不动', () => { const x = game({}).go(12000), w = x.of('wag'); assert.ok(w.length >= 6, w.length); for (let i = 0; i < 20; i++) { x.g.shake({ ax: i % 6 < 3 ? 30 : -30, ay: 0, dt: .02 }); x.g.tick(20) } assert.equal(x.of('wag').pop(), false); assert.equal(game({ reduced: true }).go(9000).of('wag').length, 0) })
test('气泡、大字、小手机、宠物两两不压：每种屏、每句话', () => {
  const { setBig } = require('../../../core/measure.js')
  for (const big of [1, 1.3]) for (const z of (setBig(big), SIZE)) for (const run of [RUN.hp, RUN.sta, RUN.oldAll]) { const job = F.job(run), l = layout(z[0], z[1], 2, job); assert.ok(l.num.y - 62 > l.Y0, '数字压到顶上'); for (const t of SAY[job.what]) { const q = talkAt(l, t); assert.ok(l.how + 20 / l.k <= q.t + 2, `${z} ${t} 小手机压气泡 ${l.how + 20 / l.k} ${q.t}`) } }
  setBig(1)
})
test('摇：手往右一带球往左；重力不算；前后摇也算', () => {
  const f = createShake(); f({ x: 0, y: 1, z: 0 }, 0); for (let t = 20; t < 400; t += 20) assert.equal(f({ x: 0, y: 1, z: 0 }, t).m, 0); assert.ok(f({ x: 1, y: 1, z: 0 }, 420).x < 0); const g = createShake(); g({ x: 0, y: 1, z: 0 }, 0); assert.ok(g({ x: 0, y: 1, z: 2 }, 20).ay > 10)
  const x = game().go(900), b = x.g.sim.b, v = b.vx; x.g.shake({ ax: 20, ay: 0, dt: 0.02 }); assert.ok(b.vx < v)
})
test('掉下来停在宠物脚边：不压气泡、大数字、小手机；三秒以内停住', () => {
  for (const z of SIZE) for (const from of [null, { x: 40, y: 300 }, { x: z[0] - 40, y: z[1] - 60 }]) { const job = F.job(RUN.hp), lay = layout(z[0], z[1], 2, job, { from }), g = createGame({ job, lay, seed: 1, emit() {} }); g.shake(null); for (let i = 0; i < 150; i++) g.tick(20); const b = g.sim.b, q = talkAt(lay, SAY.hp[0]); assert.deepEqual([b.vx, b.vy], [0, 0]); assert.ok(b.x + lay.R < q.l || b.y - lay.R > q.b, `${z} 球在气泡后面 ${b.x} ${b.y}`); assert.ok(b.y - lay.R > lay.how + 22); assert.ok(Math.hypot(b.x - lay.pet.x, b.y - lay.pet.y) >= lay.pet.r + lay.R - 1) }
})
