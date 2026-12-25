/* 结尾那颗：大字退干净以后 400 毫秒以内收场；大字停多久不变；开局、半路一毫秒都不动。真的骰子真的输赢 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { rig } = require('./rig.js'), { seed } = require('../../run-die/test/help.js'), { createServer, CASES, MORE } = require('../demo.js'), { BEAT, BIG } = require('../engine/beat.js');
seed(6);
const END = { 赢: 'end-win', 跳着赢: 'end-leap', 掷出20: 'end-20', 幸运救场: 'end-lucky', 输: 'end-lose', 平: { ...CASES['end-win'], need: { end: 27 } }, 花幸运补上: { ...MORE['差一点'], kind: 'end', need: { end: MORE['差一点'].need && MORE['差一点'].need.mid || 16 }, nudge: true } };
/** 走到收场。回：大字停多久、退干净到收场隔多久、收场那一刻灯还在不在、从大字出来到收场一共多久 */
async function play(c, o = {}) {
  c = typeof c === 'string' ? CASES[c] : c; seed(6); const v = createServer(c), x = rig({ kind: c.kind, run: v.state(), look: 'paper', net: (t, p) => ({ ms: 200, run: v.act(t, p) }), ...o }); let on = 0, off = 0, asked = false;
  await x.until('wait'); x.s.flow.cast([0.2, -1.2]);
  for (let i = 0; i < 3000 && !x.done.length; i += 1) {
    await x.go(16); const b = x.view.big, t = x.clock.now(); if (b && !/ off/.test(b.cls)) { if (off) on = off = 0; if (!on) on = t; } else if (on && !off) off = t;
    if (o.tap && on && !off && t - on > 300 && i % 6 === 0) x.s.flow.tap();
    if (x.s.flow.st === 'ask') { if (c.nudge && x.s.flow.nudge()) { asked = true; } else if (!asked || x.s.flow.cur.canNudge === false) { x.s.flow.accept(); } }
  }
  const w = x.wins[x.wins.length - 1], out = { ok: x.done[0][1].ok, total: x.done[0][1].total, need: x.done[0][1].need, stay: off - on, gap: x.done[0][0] - off - BIG.out, all: x.done[0][0] - on, lit: !!w && x.s.scene.size.layers > 0, asked };
  x.free(); return out;
}
for (const [name, c] of Object.entries(END)) test(`结尾${name}：大字停够，退干净以后 400 毫秒以内收场`, async (t) => {
  for (const o of [{}, { tap: true }, { reduced: true }, { gl: false }]) { const r = await play(c, o), tag = `${name} ${JSON.stringify(o)} ${JSON.stringify(r)}`; t.diagnostic(tag);
    assert.ok(r.gap >= -32 && r.gap <= 400, tag); if (!o.tap && !r.asked && r.ok) assert.ok(Math.abs(r.stay - BIG.in - BIG.rest) <= 32, tag); if (o.gl !== false) assert.ok(r.lit, tag + ' 灯先掐了'); }
  if (name === '平') { const r = await play(c); assert.equal(r.total, r.need); } if (name === '花幸运补上') assert.ok((await play(c)).asked, '没走到花幸运那一步');
});
test('开局、半路：有没有这一条，从大字出来到收场一毫秒不差；结尾关掉这一条就空停', async () => {
  const was = BEAT.bow; try {
    for (const k of Object.keys(CASES).filter((q) => !q.startsWith('end'))) { BEAT.bow = was; const a = await play(k); BEAT.bow = 1e6; assert.deepEqual(await play(k), a, k); }
    const r = await play(END.平); assert.ok(r.gap > 700, JSON.stringify(r));
  } finally { BEAT.bow = was; }
});
