'use strict'
// 第 51 条：往右划的题，字从离屏边够远的地方起手，安卓不会当成返回。44 不够，起笔线改到 76，见 q-edge/lead.test.js；没开掷骰的版心照旧。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), P = path.join(__dirname, '../../../pages/playrun/components')
const { Model, pad } = require(P + '/q-story/engine/model.js'), { layout } = require(P + '/q-table/engine/layout.js')
const LONG = '把录音机抱到门口，按下播放，让整条街都听见她十一年前说过的那句话', wide = (c, z) => Array.from(String(c)).reduce((s, x) => s + (x > '\u2000' ? z : z * 0.55), 0)
function play(W, labels, dice) {
  const s = { t: 0, got: [] }; s.m = Model({ W, top: W < 350 ? 96 : 122, bottom: W < 350 ? 540 : 806, look: 'paper', dice, data: { stepId: 'a', q: '门关着', body: '里面有人说话。', hints: [], options: labels.map((label, i) => ({ id: 'o' + i, label })) }, measure: wide, reduced: false, now: () => s.t, on: (n, v) => { if (n === 'answer') s.got.push(v) } })
  s.run = (n) => { for (let i = 0; i < n; i += 1) { s.t += 1 / 60; s.m.step(1 / 60, s.t) } }; return s
}
for (const W of [320, 360, 390, 430]) test(`剧情 ${W} 宽：每一行第一个字离左边不少于 44，右边不出版心，长选项排得下`, () => {
  for (const L of [['敲门', '推门'], [LONG, LONG.slice(0, 20)]]) { const s = play(W, L); assert.ok(s.m.z.fits, '排不下'); for (const r of s.m.z.runs) for (const l of r.lines) { assert.ok(l.x >= 44, String(l.x)); assert.ok(l.x + l.w <= W - pad(W).r + 0.5, `${r.text} 出去了 ${l.x + l.w}`) } }
})
test('从行首左边一点、第一个字、行中间起手往右划，都能写完交上', () => {
  for (const from of [-14, 2, 20]) { const s = play(390, ['敲门', '推门']); s.run(120); const r = s.m.z.m.o[1], l = r.lines[0], y = l.y + r.lh / 2; assert.equal(s.m.down([l.x + from, y]), true); for (let x = l.x + from; x < l.x + r.L + 12; x += 4) { s.m.move([x, y]); s.run(1) } s.run(60); s.m.up(); s.run(120); assert.deepEqual(s.got, [{ index: 1 }], '从 ' + from + ' 起手') }
})
test('没开掷骰的版心不变，起笔离屏边 76（真机 51、89）', () => { assert.deepEqual([pad(390, false), pad(320, false)], [{ l: 28, r: 28 }, { l: 24, r: 24 }]); assert.equal(play(390, ['敲门'], false).m.z.m.o[0].lines[0].x, 76) })
test('证据表：开了掷骰第一列从 76（320 宽 64）起，每列都在表里；没开的照旧', () => {
  for (const W of [320, 390]) { const o = { columns: ['时间', '谁', '在哪', '做了什么'], rows: Array.from({ length: 6 }, (_, i) => ({ id: i, cells: ['20:1' + i, '灯塔管理员', '白塔渡口候船室', '把录音机抱到门口'] })), rules: [], W, top: 150, bottom: W < 350 ? 600 : 740, measure: (t, z) => wide(t, z) }, on = layout(Object.assign({ dice: true }, o)), off = layout(Object.assign({ dice: false }, o))
    assert.equal(on.cx[0], W < 350 ? 64 : 76); assert.equal(off.cx[0], 25); assert.ok(on.cx[3] + on.cw[3] <= W - 24.5); assert.ok(on.rows.every((r) => r.cells.every((c) => c.length <= 2))) }
})
