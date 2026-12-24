'use strict'
// 骰子一定停得下来：一格走 16、50 毫秒，忽快忽慢（16～50）各 100 局，朝人的那一面就是服务器给的，停下以后一定往下走
{ const g = require('../../../pages/playrun/components/run-die/engine/glyph.js'), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank }
const test = require('node:test'), assert = require('node:assert/strict'), D = '../../../pages/playrun/components/'
const { shown, seed } = require(D + 'run-die/test/help.js'), { rig } = require(D + 'run-duel/test/rig.js'), { createServer } = require(D + 'run-duel/demo.js')
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], N = 100

module.exports = (which) => { const [name, frame, k] = [['16 毫秒一格', () => 16, 0], ['50 毫秒一格', () => 50, 1], ['忽快忽慢', () => 16 + Math.random() * 34, 2]][which]; test(`${N} 局 · ${name}：都停得下来，点数对，往下走了`, async () => {
  seed(41 + k); let most = 0
  for (let i = 0; i < N; i++) {
    const n = i % 20 + 1, mode = [undefined, 'advantage', 'disadvantage'][i % 3], other = 1 + (i * 7) % 20, v = createServer({ kind: ['mid', 'end', 'first'][i % 5 === 4 ? 2 : i % 2], dice: mode ? [n, other] : [n], mode: i % 5 === 4 ? undefined : mode, stat: { hp: 2, sta: 3, luck: i % 4 }, deeds: [] })
    const kind = ['mid', 'end', 'first'][i % 5 === 4 ? 2 : i % 2], x = rig({ kind, run: v.state(), look: LOOKS[i % 4], frame: 16, net: (t, p) => ({ ms: [0, 300, 2000, 7900][i % 10 === 9 ? 3 : i % 3], run: v.act(t, p) }) })
    const till = async (st, max) => { let t = 0; while (t < max && ![].concat(st).includes(x.s.flow.st)) { const d = frame(); await x.go(d, d); t += d } assert.ok([].concat(st).includes(x.s.flow.st), `第 ${i} 局 停在 ${x.s.flow.st}，等 ${st}`); return t }
    await till('wait', 6000); x.s.flow.cast([Math.random() * 3 - 1.5, -Math.random() * 3]); const t = await till('sum', 16000); most = Math.max(most, t - (i % 10 === 9 ? 7900 : 0))
    const s = shown(x.s.die.body, x.s.scene.view), want = v.raw[{ mid: 'mid', end: 'end', first: 'start' }[kind]].n; assert.equal(s.num, want, `第 ${i} 局`)
    await till(['ask', 'done'], 14000); if (x.s.flow.st === 'ask') { x.s.flow.accept(); await till('done', 4000) }
    x.free()
  }
  console.log(`${name}：最慢 ${Math.round(most)} 毫秒停下`)
}) }
