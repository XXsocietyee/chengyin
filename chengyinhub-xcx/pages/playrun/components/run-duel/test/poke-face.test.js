// 点数回得晚，宠物拨一下再停：停下来要看得清是几。棱正对着人的时候左右两面一样正，等于没停好。
const test = require('node:test'), assert = require('node:assert/strict'), { seed, shown } = require('../../run-die/test/help.js'), { VX, FC, qv } = require('../../run-die/engine/geom.js'), { rig } = require('./rig.js'), { createServer } = require('../demo.js');
/* 二十面里最正的两面差多少 */
const gap = (B, V) => { const ex = V.dx - B.p[0], ez = -V.dz - B.p[2], l = Math.hypot(ex, ez), eye = [ex / l * Math.cos(.36), Math.sin(.36), ez / l * Math.cos(.36)], P = VX.map(v => qv(B.q, v)), d = FC.map(f => { const n = [0, 1, 2].map(k => f.v.reduce((s, i) => s + P[i][k], 0)); return n.reduce((s, v, k) => s + v * eye[k], 0) / Math.hypot(...n); }).sort((a, b) => b - a); return d[0] - d[1]; };
for (const [name, slow] of [['快手机', 1], ['慢手机', 40]]) test(`宠物拨完停下来，朝人的只有一面（${name}）`, async () => {
  const was = Date.now; let t = 0, k = 0, bad = 0; Date.now = () => (k++ % 4 ? t : t += slow);   // 「这一帧算了多久」也固定住，每次都一样
  try {
    for (let i = 0; i < 120; i++) {
      seed(4000 + i); const n = 1 + i % 20, look = ['stardust', 'paper', 'survival', 'cyber'][i % 4], v = createServer({ kind: 'mid', dice: [n], stat: { hp: 2, sta: 5, luck: i % 6 }, deeds: [] }), x = rig({ kind: 'mid', run: v.state(), look, frame: 32, net: (a, p) => ({ ms: i % 2 ? 2000 : 3000, run: v.act(a, p) }) });
      await x.go(400, 100); x.s.flow.hold(false); await x.until('wait'); x.s.flow.cast([Math.random() * 3 - 1.5, -Math.random() * 3]); assert.equal(await x.until('sum'), 'sum');
      if (gap(x.s.die.body, x.s.scene.view) < .02) bad++; else assert.equal(shown(x.s.die.body, x.s.scene.view).num, n); x.free();
    }
  } finally { Date.now = was; }
  assert.ok(bad <= 1, `120 把里 ${bad} 把分不清是几`);
});
