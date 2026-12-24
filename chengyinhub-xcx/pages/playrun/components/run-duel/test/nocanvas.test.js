/* 拿不到画布：不许整页空白。从打开算起 1.5 秒内要有东西看、能掷 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { shell } = require('./shell.js');
for (const ask of ['mute', 'mute-cv', 'late', 'dead', 'null']) for (const name of ['first-win', 'mid-win']) test(`${name} 画布 ${ask}：1.5 秒内出平面的两颗，照样掷完，晚到的不再冒出来`, async () => {
  const s = shell({ name, ask }), c = s.c; try {
    await s.go(1540); assert.ok(c._s && c.data.flat, '平面的该出来了'); assert.equal(c.data.cvs.length, 0); assert.equal(c._s.scene.gl, null);
    assert.equal(await s.until('wait'), 'wait'); await s.go(700); assert.ok(c.data.flatA.on && c.data.flatB.on); assert.match(c.data.flatA.num, /^\d+$/); assert.equal(c.data.hand, true);
    const p = c._s.die.at(); c.onDown(s.tap(p.x, p.y)); await s.go(48); c.onMove(s.tap(p.x + 20, p.y - 80)); await s.go(16); c.onUp(); assert.equal(c._s.flow.st, 'net');
    const a = s.of('act'); assert.equal(a.length, 1); await s.go(300); s.set({ run: s.v.act(a[0].type, a[0].payload) }); let num = ''; for (let i = 0; i < 700 && !s.of('done').length; i++) { await s.go(16); if (c.data.flatA.on) num = c.data.flatA.num; }
    const d = s.of('done'); assert.equal(d.length, 1); assert.equal(num, String(d[0].total), '点数看得清'); assert.equal(c.data.flat, true, '晚到的画布不许又冒出来');
    s.detach(); await s.go(64); assert.equal(s.left(), 0); if (ask === 'late' || ask === 'dead') assert.ok(s.cvs.every(k => k.width === 1), '画布还掉');
  } finally { s.w.end(); }
});
test('没回话就关掉、开了又开：什么都不剩，晚到的不动新的那块', async () => {
  const s = shell({ name: 'mid-win', ask: 'late' }), c = s.c; try { await s.go(400); s.set({ show: false }); await s.go(16); assert.equal(c.data.live, false); assert.ok(!c._s); s.set({ show: true }); await s.go(3000); assert.equal(c.data.flat, true); assert.equal(c._s.flow.st, 'wait'); s.detach(); await s.go(2000); assert.equal(s.left(), 0); } finally { s.w.end(); }
});
test('切到后台时画布本来就不走：不算坏，回来还是立体的', async () => {
  const s = shell({ name: 'mid-win' }), c = s.c; try { await s.go(32); s.hide(); await s.go(4000); s.show(); await s.go(1800); assert.equal(c.data.flat, false); assert.ok(c._s.scene.gl); assert.equal(c._s.flow.st, 'wait'); s.detach(); assert.equal(s.left(), 0); } finally { s.w.end(); }
});
test('立体的起不来换平面的；平面的也起不来，报一次就让开', async () => {
  for (const bad of [1, 9]) {
    let n = 0; const s = shell({ name: 'mid-win', before: c => { const f = c._start; c._start = function (...a) { if (n++ < bad) throw new Error('起不来'); return f.apply(this, a); }; } }), c = s.c; try {
      let err = null; try { await s.go(3200); } catch (e) { err = e; }
      if (bad === 1) { assert.equal(err, null); assert.equal(c.data.flat, true); assert.equal(c._s.flow.st, 'wait'); assert.equal(s.of('done').length, 0); }
      else { assert.match(String(err), /起不来/); await s.go(3200); assert.deepEqual(s.of('done'), [{ kind: 'mid', blocked: true, broken: true }]); assert.equal(c.data.live, false); assert.equal(c.data.cvs.length, 0); }
      s.detach(); assert.equal(s.left(), 0);
    } finally { s.w.end(); }
  }
});
test('一出生就带着 show（总控就是这么挂的）：属性监听比 attached 先跑，不许报错', async () => {
  const { world } = require('../../run-open/test/kit/mount.js'), { ground } = require('./fake/ground.js'), { createServer, CASES } = require('../demo.js'), w = world({ noCanvas: true, wire: k => { k.properties = k.data; k.selectComponent = () => ground(390, 844); } });
  try { const m = w.mount(require('path').join(__dirname, '..'), { show: true, look: 'paper', run: createServer(CASES['mid-win']).state(), data: { kind: 'mid' } }); await w.T.go(100); assert.equal(m.data.live, true); assert.equal(m.data.flat, true); await w.T.go(2000); assert.equal(m.c._s.flow.st, 'wait'); m.detach(); assert.equal(w.T.size(), 0); } finally { w.end(); }
});
/* 分点那屏重进：叫镜头退、阿蓬站中间、骰子收走的那几句，在画布到以前就来了 */
for (const ask of ['', 'late', 'mute-cv', 'dead']) test(`画布${ask || '好的'}：还没建好时说的话，建好以后按次序补上，只补一次`, async () => {
  let made = 0; const s = shell({ name: 'mid-win', ask, before: c => { const f = c._start; c._start = function (...a) { const r = f.apply(this, a); made++; return r; }; } }), c = s.c; try {
    assert.ok(!c._s, '画布还没到'); c.cue('cam', 'to', [{ dz: .3, dx: 0 }]); c.cue('cam', 'to', [{ dz: 1.2, dx: 0 }]); c.cue('rival', 'vanish', [0]); assert.equal(c._said.length, 2, '同一句留最后一次');
    await s.go(3400); assert.ok(c._s && made >= 1); const g = c._s.geo(); assert.ok(Math.abs(g.cam.dz - 1.2) < .02, '镜头没退：' + g.cam.dz); assert.equal(c._said, null, '建好以后不再记');
    c.cue('cam', 'to', [{ dz: .5, dx: 0 }]); await s.go(1600); assert.ok(Math.abs(c._s.geo().cam.dz - .5) < .02, '后面的照常');
    s.set({ show: false }); await s.go(900); s.set({ show: true }); await s.go(3400); assert.ok(Math.abs(c._s.geo().cam.dz) < .3, '上一回的话不带进来：' + c._s.geo().cam.dz); s.detach(); await s.go(2000); assert.equal(s.left(), 0);
  } finally { s.w.end(); }
});
