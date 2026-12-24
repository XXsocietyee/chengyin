'use strict'
/* 落定不晃、等服务器时不动。规则：docs/delivery/dice-run/still-table.md。
   停了以后逐帧连取 3 秒，横向一点不变；等服务器 0.1 秒、3 秒，位置不变。最后几条把旧写法放回去，同一把尺子必须量出来。 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), Module = require('module')
const XCX = path.resolve(__dirname, '../../..'), C = path.join(XCX, 'pages/playrun/components'), at = (f) => path.join(C, f)
const STOP = 350, LONG = 3000, J = JSON.stringify

/** 换掉几处源码再装起来，不碰原文件；swap = {文件: [[原来的, 换成的]]}，用到它们的都重新装 */
function load(entry, swap = {}) {
  const seen = {}, want = Object.fromEntries(Object.entries(swap).map(([f, v]) => [at(f), v]))
  const get = (file) => {
    if (seen[file]) return seen[file].exports
    let src = fs.readFileSync(file, 'utf8'); for (const [a, b] of want[file] || []) { assert.equal(src.split(a).length, 2, '源码里找不到：' + a); src = src.replace(a, () => b) }
    const m = (seen[file] = new Module(file)); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)); m.require = (id) => (id[0] === '.' ? get(require.resolve(path.resolve(path.dirname(file), id))) : require(id)); m._compile(src, file); return m.exports
  }
  return get(at(entry))
}
/** 每一帧都和第一帧一样 */
const same = (list, name) => { assert.ok(list.length > 30, name + '：只取到 ' + list.length + ' 帧'); list.forEach((v, i) => assert.equal(J(v), J(list[0]), name + '：第 ' + i + ' 帧动了')) }

/* ---------- 身子 ---------- */
const POKE = { 点肚子: (b) => { b.kick(4, 0, .1, .45); b.lean(-.92); b.squash(-1.6) }, 点头: (b) => { b.kick(0, -5, 0, .85); b.squash(-3.4) }, 歪一下: (b) => b.lean(1), 压一下: (b) => b.squash(-7), 撒手: (b, go) => { b.press(.1, .5); go(10); b.drag(.12, .5, .05, .01); go(3); b.loose() } }
function body(createBody) {
  for (const [name, f] of Object.entries(POKE)) for (const dt of [1000 / 60, 1000 / 30, 50]) {
    let t = 0; const b = createBody({ clock: () => t }), one = () => { t += dt; const s = b.step(); return [s.squash, s.lean, s.soft ? s.soft.dx : 0, s.soft ? s.soft.dy : 0] }, go = (n) => { for (let i = 0; i < n; i++) one() }
    f(b, go); const run = []; for (let q = 0; q < STOP; q += dt) run.push(one())
    for (let k = 0; k < 4; k++) { const v = run.map((r) => r[k]), hi = Math.max(0, ...v), lo = Math.max(0, ...v.map((n) => -n)); assert.ok(Math.min(hi, lo) <= Math.max(hi, lo) * .02 + 1e-9, name + '：摆过头 ' + (Math.min(hi, lo) / Math.max(hi, lo) * 100).toFixed(0) + '%') }
    const rest = []; for (let q = 0; q < LONG; q += Math.min(dt, 30)) rest.push(one()); assert.deepEqual(rest[0], [0, 0, 0, 0], name + '：0.35 秒还没停'); same(rest, name)
  }
}
test('宠物的身子：推、点、压、撒手，过冲不到 2%，0.35 秒停死，之后 3 秒不动', () => body(load('run-pet/body.js').createBody))

/* ---------- 地面上的宠物：扔出去、放下、头上顶着纸 ---------- */
function ground(createScene, look) {
  let t = 0, log = []; const ctx = () => new Proxy({}, { get: (q, k) => (k in q ? q[k] : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || a) * (h || b)) }) : (...a) => { if (/translate|rotate|transform|drawImage/.test(String(k))) log.push([k, ...a.filter((n) => typeof n === 'number')]); return { addColorStop() {} } }), set: (q, k, v) => ((q[k] = v), true) }), make = (w, h) => ({ width: w, height: h, getContext: () => ({ ...{} , __proto__: new Proxy({}, { get: (q, k) => (k === 'getImageData' || k === 'createImageData' ? (a, b, w1, h1) => ({ data: new Uint8ClampedArray(4 * (w1 || a) * (h1 || b)) }) : () => ({ addColorStop() {} })) }) }) })
  const s = createScene({ base: () => t, make, W: 390, H: 844, pet: 'peng', look, pal: 'default', mode: 'free', emit() {}, onView() {}, sheets: () => ({ get: () => ({ width: 2880, height: 1524 }), ready: () => true, failed: () => false, keep() {}, clear() {} }) }), x = ctx()
  const go = (ms, f) => { for (let q = 0; q < ms; q += 1000 / 60) { t += 1000 / 60; s.frame(); if (f) f() } }
  s.carry({ width: 60, height: 80 }); go(1500); s.pose('idle', 12)
  const b = s.box(), p = [b.x, b.bottom - b.h / 2]; s.hold(...p); for (let i = 0; i < 20; i++) { p[0] += 6; p[1] -= 8; s.hold(...p); go(16) } assert.ok(Math.abs(s.body.swing) > .1, '拎着没跟手甩')
  s.fling(300, 200); for (let i = 0; i < 400 && s.flying; i++) go(16); assert.ok(!s.flying); go(STOP)
  const all = [], drew = []; let n = 0; go(LONG, () => { log = []; s.paint(x); all.push([s.box().x, s.body.swing, s.body.lean, s.body.squash]); if (++n > 40 /* 脚下的灰散完了 */) drew.push(log.filter((c) => !(c.length === 5 && c[3] === c[4]) /* 空中飘的尘是方的 */)) }); assert.equal(all[0][1], 0); same(all, look + ' 扔出去落地以后'); if (look === 'paper') same(drew, '画出来的每一笔')
}
for (const look of ['paper', 'stardust']) test('扔出去落地以后：身子不再甩，头上那张纸不再晃，' + look, () => ground(load('run-ground/scene.js').createScene, look))

/* ---------- 小游戏：装进假的小程序里真的玩 ---------- */
const { createEnv } = require('../pet/lib/host.js'), DIR = 'pages/playrun/components/run-pet-mode/index', RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'mian' }
const LEG = { turn: { thing: 'gramo', part: 'crank' }, code: { thing: 'telegraph' }, strike: { thing: 'clock', part: 'hand' }, catch: { thing: 'mailbox', item: 'letter' }, hide: { thing: 'portico' }, toss: { thing: 'well', item: 'coin' }, hop: { thing: 'doll' }, pose: { thing: 'camera' }, fit: { thing: 'boat' }, light: { thing: 'tree' }, watch: { thing: 'clock' }, dice: { thing: 'crate' }, d20: { thing: 'crate' }, ask: { thing: 'doll', ask: { open: '你好呀，坐下来说说话。', items: [{ q: '一', say: '这一句说得很长很长很长很长很长很长很长。' }, { q: '二', say: '好。' }] } } }
async function open(play, look = 'paper') {
  const e = createEnv({ root: XCX }), leg = { play, stop: 3, m: 0, m0: 300, arrived: true, got: true, carry: 'card', ...LEG[play] }, i = e.make(DIR, { show: true, look, run: RUN, data: { leg, anchor: 1, seed: 5, art: { base: 'x' } } }), x = { e, i, s: i.self, drawn: [] }, tell = i.self.tell
  i.self.tell = function (m, a, ...r) { if (m === 'things') x.drawn = a; return tell.call(this, m, a, ...r) }
  x.tap = (px, py) => { x.s.feed('down', { x: px, y: py, t: x.s.k.now() }); x.s.feed('up', { x: px, y: py, t: x.s.k.now() }) }
  x.wait = (ms) => e.clock.wait(ms)
  /* 每一样：左右、歪、斜、宽窄，连它会动的层。钟面自己的两根针在走时、船的烟在飘，不算 */
  x.see = (skip) => x.drawn.filter((q) => !skip || !skip(q)).map((q) => [q.id, q.x, q.rot || 0, q.sk || 0, q.sx, q.sy, look === 'stardust' ? 0 : q.up /* 星尘的镜头整个慢慢上下，见表 */, (q.layers || []).filter((l) => !/-(hour|min|smoke)@/.test(l.src)).map((l) => [l.src, l.x, l.rot, l.dx, l.dy, l.sx, l.sy])])
  x.watch = async (name, ms = LONG, skip) => { const l = []; for (let t = 0; t < ms; t += 16) { await e.clock.tick(16); l.push(x.see(skip)) } assert.ok(l[0].length, name + '：什么都没画'); same(l, name) }
  x.done = () => { i.props({ show: false }); assert.deepEqual(e.errors, []) }
  await x.wait(2500); if (play) { x.s.start(); await x.wait(100); assert.ok(x.s.gs, play + ' 没开始') } return x
}
const until = async (x, f, ms = 20000) => { for (let t = 0; t < ms && !f(); t += 16) await x.e.clock.tick(16); assert.ok(f(), '没等到') }
const LOOKS = ['paper', 'stardust']
for (const look of LOOKS) {
  test('问：答话时摇得不过 .045 弧度（12-24 的 41 号单子又照回网页），说完 0.7 秒站住，' + look, async () => { const x = await open('ask', look); await until(x, () => x.s.gs.st === 'you' && x.s.gs.t > x.s.gs.talk && x.s.gs.t > 1000); x.s.gs = x.s.g.input(x.s.gs, { type: 'pick', i: 0 }); await until(x, () => x.s.gs.t < x.s.gs.talk); await x.wait(STOP); assert.ok(x.s.gs.talk - x.s.gs.t > 1500); const tilt = []; while (x.s.gs.t < x.s.gs.talk) { await x.e.clock.tick(16); tilt.push(x.drawn.find((q) => q.id === 'prop').rot) } assert.ok(Math.max(...tilt) <= .072 && Math.min(...tilt) >= -.072 /* 娃娃自己那 .025 也在里面 */, tilt.join()); await x.wait(700); assert.ok(x.see().every((q) => Math.abs(q[2]) <= .026)); x.done() })
  test('藏：猜了以后柱子不左右抖，0.35 秒停死；等人猜的时候也不动，' + look, async () => {
    const x = await open('hide', look), col = (q) => !/^c\d/.test(q.id); await until(x, () => x.s.gs.st === 'pick'); await x.watch('等人猜', LONG, col); const was = x.see(col).map((q) => [q[1], q[2]])
    x.tap(195, 400); const l = []; for (let t = 0; t < STOP; t += 16) { await x.e.clock.tick(16); l.push(x.see(col)) } assert.ok(l.some((q) => q.some((c) => c[4] !== l[l.length - 1][0][4])), '点了没反应'); l.forEach((q) => assert.deepEqual(q.map((c) => [c[1], c[2]]), was)); await x.watch('猜完', 1200, col); x.done()
  })
  test('敲钟、按电报：敲完 0.35 秒停死，' + look, async () => { for (const p of ['strike', 'code']) { const x = await open(p, look); if (p === 'code') await until(x, () => x.s.gs.st === 'you'); x.tap(195, 500); await x.wait(p === 'strike' ? 700 : STOP + 50); if (p === 'strike') { assert.ok(x.s.gs.wait > 0) } const bar = (q) => q.id === 'dial' || q.id[0] === 'm'; await x.watch(p, p === 'strike' ? 300 + 1000 : 600, p === 'strike' ? (q) => q.id !== 'prop' : bar); x.done() } })
}
test('摇：松手以后 0.35 秒停死，之后 3 秒不动', async () => {
  const x = await open('turn'); x.s.feed('down', { x: 255, y: 400 }); for (let i = 1; i < 60; i++) { x.s.feed('move', { x: 195 + 60 * Math.cos(i * .16), y: 400 + 60 * Math.sin(i * .16) }); await x.e.clock.tick(16) } const r = x.s.gs.rot; assert.ok(r > 1); x.s.feed('up', { x: 0, y: 0 }); await x.wait(STOP + 20); await x.watch('摇'); x.done()
})
test('投：手里那张只轻轻浮（41 号），别的不动；换了位置以后停死', async () => {
  const x = await open('toss'); x.tap(195, 700); await x.wait(1300) /* 从路上转过来站好 */; const hand = (q) => /^i\d/.test(q.id); await x.watch('拿着', LONG, hand); for (let n = 0; n < 2; n++) { const t = x.s.k.now(); x.s.feed('down', { x: 195, y: 700, t }); x.s.feed('move', { x: 195, y: 600, t: t + 60 }); x.s.feed('up', { x: 195, y: 500, t: t + 100 }); await until(x, () => !x.s.gs.fly && x.s.gs.cur) ; await x.wait(STOP) } await x.watch('投完', LONG, hand); x.done()
})
test('骰子：停稳以后不颤', async () => { const x = await open('dice'); x.s.tapBtn(); await until(x, () => x.s.gs.at > 0); const die = (q) => q.id !== 'die', l = []; for (let t = 0; t < 400; t += 16) { await x.e.clock.tick(16); if (x.s.gs.st === 'roll' && !x.s.gs.die.on) l.push(J([x.s.gs.die.p, x.s.gs.die.q, x.see(die)])) } assert.ok(l.length > 20); assert.equal(new Set(l).size, 1); x.done() })
test('十四样都开着不碰：立着的那样东西 3 秒不动；船、树、娃娃照 41 号自己轻轻晃，不过 .025 弧度', async () => {
  await Promise.all(Object.keys(LEG).map(async (p) => { const x = await open(p); await x.wait(1900) /* 第一遍示范完了，第二遍还没到 */; if (x.drawn.some((q) => q.id === 'prop') && !/^(code|ask|hop|fit|light)$/.test(p)) await x.watch(p, 2900, (q) => q.id !== 'prop'); x.done() }))
  for (const thing of ['clock', 'robot']) { const M = load('run-pet-mode/move.js'), m = M.create(), l = []; for (let i = 0; i < 190; i++) { M.step(m, {}, .016); const d = M.draw(thing, m, {}, { t: i * .016, date: new Date(0) }); l.push([d.rot, d.k, d.layers.map((q) => [q.pic, q.rot, q.dx, q.sx])]) } same(l, thing) }
})
test('立起来的字：不来回晃，0.35 秒站住，之后不动', () => {
  const { createWords } = load('run-pet-mode/words.js'); for (const look of ['paper', 'stardust']) { const W = createWords(() => ({})), want = [{ id: 'a', text: '3', d: 30, x: 0, u: 8 }], l = []; let top = 0; for (let t = 0; t < 4000; t += 16) { W.sync(want, { look, dt: .016 }); const b = W.list[0]; top = Math.max(top, b.a); if (t > (look === 'paper' ? STOP : 440)) l.push([b.a, b.x, b.y, b.hop]) } assert.ok(top <= Math.PI / 2 * 1.02); same(l, look) }
})
test('赢了等奖励：0.1 秒、3 秒，画面上的东西不动；三个点一起慢慢明暗，小牌宽固定', async () => {
  for (const ms of [100, 3000]) { const x = await open('strike'); for (let i = 0; i < 1500 && x.s.gs; i++) { const v = x.s.g.view(x.s.gs); if (v.dial.hot && x.s.gs.wait <= 0) x.tap(200, 300); await x.e.clock.tick(33) } await x.wait(2500); assert.equal(x.s.data.gift.st, 'wait'); const was = J(x.see()), l = []; for (let t = 0; t < ms; t += 16) { await x.e.clock.tick(16); l.push(J(x.see())) } assert.ok(l.every((q) => q === was), '等 ' + ms + ' 毫秒时动了'); x.i.props({ run: { ...RUN, gifts: [{ stop: 3, k: 'luck', n: 1 }] } }); await x.wait(50); assert.equal(x.s.data.gift.st, 'done'); const rest = (q) => J(JSON.parse(q).filter((o) => o[0] !== 'paper')); assert.equal(rest(J(x.see())), rest(was)); /* 奖励到了它会跳一下，举着的纸跟着手走，别的都不动；落地以后一样不差 */ await x.wait(2500); assert.equal(J(x.see()), was); x.done() }
  const css = fs.readFileSync(at('run-pet-mode/index.wxss'), 'utf8'); assert.match(css, /\.rm__d\{[^}]*animation:rmDot 2\.4s ease-in-out \.6s 3\b/); assert.ok(!/animation-delay/.test(css)); assert.match(/@keyframes rmDot\{.*?\}\}/.exec(css)[0], /^[^t]*$|opacity/); assert.ok(!/translate/.test(/@keyframes rmDot\{.*?\}\}/.exec(css)[0])); assert.match(css, /\.rm__chip\{[^}]*min-width:86px/)
  assert.deepEqual([...css.matchAll(/animation:(\w+)[^;}]*infinite/g)].map((m) => m[1]), []) /* 六秒没回来就换成重试，转三下正好够 */; for (const m of css.matchAll(/@keyframes (\w+)\{(.*?)\}\}/g)) if (!/^rm(Side|Turn|Now2?)$/.test(m[1]) /* 到站那颗圆钮带一点歪，41 号 */) assert.ok(!/translateX|rotate/.test(m[2]), m[1] + ' 左右晃')
})

/* ---------- 归零的球 ---------- */
const F = require(at('run-ball/engine/fields.js')), { layout } = require(at('run-ball/engine/layout.js')), { RUN: BALL, reply } = require(at('run-ball/demo.js'))
const HANDS = (g, q) => g.shake({ ax: Math.sin(q / 45) * 22, ay: Math.cos(q / 70) * 16, dt: .016 })      // 一直在摇
function ball(createGame, ms) {
  for (const run of [BALL.hp, BALL.sta, BALL.all]) for (let seed = 1; seed < 6; seed++) {
    const job = F.job(run), out = []; let g; g = createGame({ job, lay: layout(390, 844, 2, job), seed, emit: (k, v) => out.push([k, v]) }); const heal = () => out.find((e) => e[0] === 'act'); let t = 0
    while (!heal()) { HANDS(g, t); g.tick(16); assert.ok((t += 16) < 120000) } const l = [], pos = () => [g.sim.b.x, g.sim.b.y, g.sim.b.r, g.sim.b.vx], n = out.length; for (let q = 0; q < 700; q += 16) g.tick(16)      // 心飞上去那一段球已经按住了
    for (let q = 0; q < ms; q += 16) { HANDS(g, q); g.tick(16); l.push(pos()) } l.forEach((v) => assert.equal(J(v), J(l[0]), '等 ' + ms + ' 毫秒时球动了')); g.receipt(reply(run, heal()[1].payload)); for (let q = 0; q < 1200; q += 16) { g.tick(16); assert.equal(J(pos()), J(l[0]), '回来以后球动了') } assert.equal(g.phase, 'cheer'); assert.ok(!out.slice(n).some((e) => e[0] === 'lean'))
  }
}
test('球：数到 0 等服务器，0.1 秒、3 秒都一点不动，手还在摇也不动；0.6 秒以后才慢慢明暗', () => { const { createGame } = load('run-ball/engine/game.js'); ball(createGame, 100); ball(createGame, 3000) })
test('球：没连上，之后 3 秒不动', () => {
  const { createGame } = load('run-ball/engine/game.js'), job = F.job(BALL.hp), lay = layout(390, 844, 2, job); let g, done; g = createGame({ job, lay, seed: 3, emit: (k) => { if (k === 'act') done = 1 } }); let t = 0; while (!done) { HANDS(g, t += 16); g.tick(16) } for (let i = 0; i < 90; i++) g.tick(16); g.fail(); for (let q = 0; q < STOP; q += 16) g.tick(16); const l = []; for (let q = 0; q < LONG; q += 16) { g.tick(16); l.push([g.sim.b.x, g.sim.b.y, g.sim.b.r]) } same(l, '没连上时')
})
test('球：放着不动，3 秒以内停住，之后一直不动，一下不数', () => { const { createGame } = load('run-ball/engine/game.js'), job = F.job(BALL.hp), g = createGame({ job, lay: layout(390, 844, 2, job), seed: 3, emit() {} }); g.shake(null); for (let q = 0; q < 3000; q += 16) g.tick(16); const l = []; for (let q = 0; q < LONG; q += 16) { g.tick(16); l.push([g.sim.b.x, g.sim.b.y, g.left]) } same(l, '放着'); assert.equal(g.left, 60) })

/* ---------- 把旧写法放回去，要量得出来 ---------- */
const OLD = "const W = 28, calm = (x, v, h, to) => { const z = to || 0, n = v + ((z - x) * 150 - v * 8) * h; return [x + n * h, n]; };"
const NEW = /const W = 28, calm = .*?\n/.exec(fs.readFileSync(at('run-pet/body.js'), 'utf8'))[0].trim(), BODY = { 'run-pet/body.js': [[NEW, OLD]] }
test('反例：旧弹簧放回身子里，会红', () => { assert.throws(() => body(load('run-pet/body.js', BODY).createBody), /摆过头/); assert.throws(() => ground(load('run-ground/scene.js', BODY).createScene, 'paper')) })
test('反例：头上那张纸又晃，会红', () => assert.throws(() => ground(load('run-ground/scene.js', { 'run-ground/scene.js': [['x.rotate(sw * .3);', 'x.rotate(-Math.sin(t / 700) * .04 + sw * .3);']] }).createScene, 'paper'), /帧动了/))
test('反例：等服务器时球接着滚，会红', () => assert.throws(() => ball(load('run-ball/engine/game.js', { 'run-ball/engine/bounce.js': [['b.vx = b.vy = 0; say(\'over\', {})', 'say(\'over\', {})'], ['if (S.over) { b.sq', 'if (S.over && 0) { b.sq'], ['!p || S.over', '!p']] }).createGame, 3000), /球动了/))
