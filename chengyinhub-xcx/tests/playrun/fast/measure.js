'use strict'
/* node tests/playrun/fast/measure.js → docs/delivery/dice-run/fast-table.md 里那张表的数。--json 打出原始数 */
const { open: raw, LEG, XCX, TICK } = require('./lib.js'), path = require('path')
const N = 60, SKY = process.argv.includes('--sky')   // --sky：当作手机上的 Skyline，位置在渲染层挪
const open = (p, o) => raw(p, { sky: SKY, ...o })
/** 一样一样：先按下去量反应，再动 60 格，数每格 setData 几次、动的时候新开几块画布、新取几张图 */
async function run(name, x, press, move, done) {
  const ms = await x.react(press), a = x.count(), t0 = process.hrtime.bigint(); let top = 0
  for (let i = 1; i <= N; i++) { const b = x.count(); move(i); await x.tick(); top = Math.max(top, x.since(b).sets) }
  const cpu = Number(process.hrtime.bigint() - t0) / 1e6 / N, r = x.since(a); if (done) { done(); await x.tick(20) }
  return { name, ms, per: +(r.sets / N).toFixed(2), top, cv: r.cv, im: r.im, cpu: +cpu.toFixed(2), err: x.e.errors.length }
}
const JOBS = {
  ...Object.fromEntries(Object.keys(LEG).map((p) => ['小游戏 ' + p, async (n) => {
    const x = await open(p); x.s.start(); await x.wait(2600); const t = () => x.s.k ? x.s.k.now() : 0, feed = (k, i) => x.s.gs && x.s.feed(k, { x: 195 + 70 * Math.cos(i * .16), y: 460 + 70 * Math.sin(i * .16), t: t() })
    return run(n, x, () => (x.node('rm__btn') && !x.node('is-hold') && x.s.data.btn ? x.s.tapBtn() : feed('down', 0)), (i) => { feed('move', i); if (i % 20 === 0) { feed('up', i); feed('down', i) } }, () => feed('up', 0))
  }])),
  拎宠物: async (n) => { const x = await open(null, { road: 1 }), b = x.s.body(), q = x.node('rm__touch'), y = b.top + b.h / 2, at = (i) => ({ x: b.x + i * 2, y: y - i * 3 }); x.i.fire(q, 'touchstart', at(0)); await x.wait(400); return run(n, x, () => x.i.fire(q, 'touchmove', at(8)), (i) => x.i.fire(q, 'touchmove', at(8 + i)), () => x.i.fire(q, 'touchend', at(70))) },
  摸宠物: async (n) => { const x = await open(null, { road: 1 }), b = x.s.body(), q = x.node('rm__touch'), y = b.top + b.h / 2; return run(n, x, () => x.i.fire(q, 'touchstart', { x: b.x, y }), (i) => x.i.fire(q, 'touchmove', { x: b.x + 18 * Math.sin(i * .5), y }), () => x.i.fire(q, 'touchend', { x: b.x, y })) },
  丢球: async (n) => { const x = await open(null, { road: 1 }), q = () => x.node('rm__ball'); return run(n, x, () => x.i.fire(q(), 'touchstart', { x: 42, y: 700 }), (i) => x.i.fire(q(), 'touchmove', { x: 42 + i, y: 700 - i * 2 })) },
  球飞出去: async (n) => { const x = await open(null, { road: 1 }); return run(n, x, () => x.s.throwBall(.2, 1.2), () => {}) },
  喂饼干: async (n) => { const x = await open(null, { road: 1 }), q = () => x.node('rm__ck'); return run(n, x, () => x.i.fire(q(), 'touchstart', { x: 105, y: 700 }), (i) => x.i.fire(q(), 'touchmove', { x: 105 + i, y: 700 - i * 2 }), () => x.i.fire(q(), 'touchend', { x: 195, y: 600 })) },
  快捷回复: async (n) => { const x = await open(null, { road: 1 }); return run(n, x, () => x.i.fire(x.node('rm__ask'), 'tap', { x: 60, y: 780 }), () => {}) },
}
/* 恢复球、扣点：用另一套假的小程序（带感应、真的画布倍数） */
const { world } = require(path.join(XCX, 'pages/playrun/components/run-open/test/kit/mount.js')), at = (c) => path.join(XCX, 'pages/playrun/components', c)
const touch = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })
async function other(name, comp, props, press, move, wait = 1500) {
  const w = world({ W: 390, H: 844, ...(SKY && { wx: { worklet: { shared: (value) => ({ value }) } }, wire: (c) => { c.renderer = 'skyline'; c.applyAnimatedStyle = () => {} } }) }), m = w.mount(at(comp), { show: true, ...props }); await w.T.go(wait); let sets = 0, feels = 0; const c = m.c, set = c.setData, cv = () => w.canvases.length
  c.setData = function (d, f) { sets++; return set.call(this, d, f) }; const of = () => m.of('feel').length; feels = of(); press(m, w); let ms = 0; const px = () => (c._game ? JSON.stringify([c._game.sim.b.x, c._game.sim.b.vx, c._game.sim.rings.length]) : ''), was = px()
  while (!sets && of() === feels && px() === was && ms < 1000) { w.T.run(TICK); ms += TICK } sets = 0; const c0 = cv(); let top = 0
  for (let i = 1; i <= N; i++) { const b = sets; move(m, i, w); w.T.run(TICK); top = Math.max(top, sets - b) } const r = { name, ms, per: +(sets / N).toFixed(2), top, cv: cv() - c0, im: 0, err: 0 }; m.detach(); w.end(); return r
}
const BALL = require(at('run-ball/demo.js')).RUN
Object.assign(JOBS, {
  '恢复球 摇': (n) => other(n, 'run-ball', { run: BALL.hp }, (m, w) => { w.acc.forEach((f) => f({ x: 0, y: 1, z: 0 })); w.acc.forEach((f) => f({ x: 2, y: 1, z: 0 })) }, (m, i, w) => w.acc.forEach((f) => f({ x: Math.sin(i / 3) * 2, y: 1 + Math.cos(i / 4), z: 0 }))),
  '恢复球 不动手': (n) => other(n, 'run-ball', { run: BALL.hp }, () => {}, () => {}),
  扣点: (n) => other(n, 'run-feel', { look: 'paper', data: {} }, (m) => m.set({ data: { event: { id: 1, type: 'lose', k: 'hp', from: 3, to: 2 } } }), () => {}, 200),
})
module.exports = { JOBS }
if (require.main === module) (async () => {
  const slow = /恢复球|扣点/, one = (k) => JOBS[k](k).catch((e) => ({ name: k, bad: e.stack.split('\n').slice(0, 3).join(' ') })), only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '', keys = Object.keys(JOBS).filter((k) => k.includes(only)), out = await Promise.all(keys.filter((k) => !slow.test(k)).map(one)); for (const k of keys.filter((q) => slow.test(q))) out.push(await one(k))   // 后几样换掉了全局的钟，一个一个来
  if (process.argv.includes('--json')) { console.log(JSON.stringify(out)); return } console.log('| 哪里 | 按下到有反应 | 每格 setData | 最多一格 | 动时新开画布 | 动时新取图 |\n|---|---|---|---|---|---|')
  out.forEach((r) => console.log(r.bad ? `| ${r.name} | ${r.bad} |` : `| ${r.name} | ${r.ms} 毫秒 | ${r.per} | ${r.top} | ${r.cv} | ${r.im} |${r.err ? ' 报错 ' + r.err : ''}`))
})()
