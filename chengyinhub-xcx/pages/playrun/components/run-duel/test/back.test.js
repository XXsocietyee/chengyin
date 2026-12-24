/* 按返回：什么时候都能收，只收一次，不多报，收干净，再进来接得上。时间是假的，画布是数东西的假显卡 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { shell } = require('./shell.js');
const FROM = { x: 200, y: 420, w: 34 }, near = (a, b, d, t) => assert.ok(Math.abs(a - b) <= d, `${t} ${a} 应该是 ${b}`);
const grab = async s => { await s.until('wait'); await s.go(200); const p = s.c._s.die.at(); s.c.onDown(s.tap(p.x, p.y)); await s.go(48); s.c.onMove(s.tap(p.x + 40, p.y - 160)); await s.go(120); };
const serve = s => { const a = s.of('act').slice(-1)[0]; s.set({ run: s.v.act(a.type, a.payload) }); };
const cast = async s => { await s.until('wait'); await s.go(200); s.c.onCast(); await s.go(300); };
/* 名字 → [哪一局, 走到那一刻] */
const WHEN = {
  刚进来: ['mid-win', s => s.go(80)], 正飞进来: ['mid-win', s => s.go(360)], 等你扔: ['mid-win', async s => { await s.until('wait'); await s.go(900); }], 手里拖着: ['mid-win', grab],
  等服务器: ['mid-again', cast], 朝点数滚着: ['mid-again', async s => { await cast(s); serve(s); await s.go(200); }], 加成在飞: ['mid-again', async s => { await cast(s); serve(s); await s.until('sum'); await s.go(300); }],
  光还在走: ['mid-again', async s => { await cast(s); serve(s); await s.until('show'); await s.go(500); }], 问你: ['mid-again', async s => { await cast(s); serve(s); await s.until('ask'); await s.go(1500); }],
  结尾等你扔: ['end-win', async s => { await s.until('wait'); await s.go(900); }], 结尾等服务器: ['end-win', cast], 结尾光在走: ['end-win', async s => { await cast(s); serve(s); await s.until('show'); await s.go(500); }],
  开局等你扔: ['first-win', async s => { await s.until('wait'); await s.go(900); }], 开局掷完: ['first-win', async s => { await cast(s); serve(s); await s.until('done'); await s.go(300); }]
};
for (const [name, [game, walk]] of Object.entries(WHEN)) for (const mode of ['立体', '平面', '减弱动态']) test(`${name}（${mode}）：收一次，收干净，再进来接得上`, async () => {
  const from = game.startsWith('first') ? null : FROM, kind = game.split('-')[0], s = shell({ name: game, ask: mode === '平面' ? 'null' : '', props: { data: { kind, from }, reduced: mode === '减弱动态' } }), c = s.c; try {
    await walk(s); assert.ok(c._s, '还开着'); const n = c.events.length, st = c._s.flow.st, a = c._s.die.at(), seen = c._s.die.flat ? c._s.die.flat.visible : c._s.die.body.visible, dot = c.data.dotOn, t0 = s.w.T.now(), rolls = s.v.log.length;
    s.set({ data: { kind, from, back: true } }); assert.equal(c.data.back, true); assert.equal(c._s.flow.st, 'done');
    s.set({ data: { kind, from, back: true } }); s.set({ data: { kind, from, back: true, icons: {} } }); c.onDown(s.tap(a.x, a.y)); c.onMove(s.tap(a.x, a.y - 90)); c.onUp(); c.onCast(); c.onAgain(); c.onAccept(); c.fail('NET'); assert.equal(c.cue('pet', 'act', ['sad']), undefined);
    if (mode === '减弱动态') { assert.equal(c._s.busy, false, '不动，只淡掉'); if (st === 'net') serve(s); await s.go(280); } else {
      const g = c._s.gone; await s.go(48); if (from) { if (seen) assert.ok(g.die.at(g.a).r < g.a.r, '50 毫秒内已经在往回走'); assert.ok(g.fade < 1, '它那颗在淡'); } else { assert.equal(c.data.none, true, '整层淡掉'); assert.equal(g.die, undefined, '不缩'); } if (st === 'net') serve(s);   // 收到一半回执到了
      await s.go(544); assert.ok(c._s, '600 毫秒里一直在'); if (from) { assert.equal(g.fade, 0, '它那颗淡没了'); near(c._s.rival.at().r, g.b.r, 0.01, '它那颗不缩'); } const end = g.die && g.die.at(g.a); if (seen && from) { near(end.x, 217, 1, 'x'); near(end.y, 437, 1, 'y'); near(end.r, mode === '平面' ? 16 : 13.6, 1, '大小'); assert.equal(c.data.dotOn, true, '换成正文里那张图'); assert.match(c.data.dotSrc, /^data:image/); } if (dot && from) assert.match(c.data.dotStyle, /translate\(14\d[.\d]*px,36\d[.\d]*px\) scale\(0\.24/); await s.go(96);
    }
    assert.ok(!c._s); assert.equal(c.data.live, false); assert.ok(s.w.T.now() - t0 < 800); assert.equal(c.events.length, n, '收的时候不许再报'); assert.equal(s.left(), 0, '东西放干净'); assert.ok(s.cvs.every(k => k.width === 1), '画布还掉');
    const run = s.v.state(); s.set({ run: JSON.parse(JSON.stringify(run)) }); await s.go(100); assert.ok(!c._s, '收完又来一份状态，不许又冒出来');
    /* 再点正文里那颗。没问过服务器的接着掷；问过的不掷第二次 */
    s.set({ data: { kind, from } }); await s.go(50); assert.ok(c._s); const slot = { first: 'start', mid: 'mid', end: 'end' }[kind], d = run[slot];
    if (d && !d.final) { await s.until('ask', 3000); assert.equal(c.data.ask, 6); assert.equal(c.data.many, true); c.onAccept(); assert.equal(s.of('act').slice(-1)[0].type, 'accept'); } else if (d && kind === 'first') assert.equal(s.of('done').slice(-1)[0].resumed, true); else if (d) { const k = s.of('act').length; await s.until('wait'); c.onCast(); await s.until('done'); assert.equal(s.of('done').slice(-1)[0].n, d.n); assert.equal(s.of('act').length, k, '点数早定了，不再问'); } /* 总控这时不会再开它：正文里直接是点数 */ else { await s.until('wait'); c.onCast(); assert.equal(s.of('act').filter(q => q.type !== 'refresh').length, 1); }
    assert.ok(s.v.log.filter(q => q !== 'accept').length <= 1, '不掷第二次'); assert.ok(s.v.log.length >= rolls); s.detach(); await s.go(32); assert.equal(s.left(), 0);
  } finally { s.w.end(); }
});
test('画布还没到就按：不冒出来，也不剩东西；收到一半拆掉、切后台也一样', async () => {
  for (const ask of ['late', 'mute', '']) { const s = shell({ name: 'mid-win', ask, props: { data: { kind: 'mid', from: FROM } } }), c = s.c; try { if (ask) await s.go(400); s.set({ data: { kind: 'mid', from: FROM, back: true } }); await s.go(16); assert.equal(c.data.live, false); await s.go(3000); assert.ok(!c._s); assert.equal(c.events.length, 0); assert.equal(s.left(), 0); s.detach(); } finally { s.w.end(); } }
  for (const how of ['detach', 'hide']) { const s = shell({ name: 'mid-win', props: { data: { kind: 'mid', from: FROM } } }), c = s.c; try { await s.until('wait'); s.set({ data: { kind: 'mid', from: FROM, back: true } }); await s.go(200); s[how](); await s.go(800); assert.equal(s.left(), 0); if (how === 'hide') { s.show(); s.detach(); } assert.equal(s.of('done').length, 0); } finally { s.w.end(); } }
});
test('扔出去了、还在等重读：收之前把这一掷问出去，不白扔', async () => {
  const s = shell({ name: 'mid-win' }), c = s.c; try {
    await cast(s); c.fail('NET'); await s.until('wait'); assert.deepEqual(s.of('act').map(a => a.type), ['roll', 'refresh']); c.onCast(); await s.go(64); assert.equal(s.of('act').length, 2, '先等重读'); s.set({ data: { kind: 'mid', back: true } }); assert.deepEqual(s.of('act').map(a => a.type), ['roll', 'refresh', 'roll']); await s.go(800); assert.equal(s.left(), 0); s.detach();
  } finally { s.w.end(); }
});
test('进出 30 次：画布、定时器都不涨；一半走完，一半收到一半就拆', async () => {
  const s = shell({ name: 'mid-win', props: { data: { kind: 'mid', from: FROM } } }), c = s.c; try {
    for (let i = 0; i < 30; i++) {
      await s.until('wait', 4000); await s.go([0, 200, 700][i % 3]); s.set({ data: { kind: 'mid', from: FROM, back: true } }); await s.go(i % 2 ? 620 : 700); if (i % 2) s.c._free(); assert.equal(s.left(), 0, '第 ' + (i + 1) + ' 次'); assert.ok(s.cvs.every(k => k.width === 1)); s.set({ data: { kind: 'mid', from: FROM } }); await s.go(32);
    }
    s.detach(); assert.equal(s.left(), 0); assert.equal(s.of('act').length, 0);
  } finally { s.w.end(); }
});
test('开局：收到一半才知道正文里那颗在哪，从当时那儿接着缩过去，不跳', async () => {
  const s = shell({ name: 'first-win', props: { data: { kind: 'first' } } }), c = s.c, at = { x: 24, y: 610, w: 35 }; try {
    await s.until('wait'); await s.go(600); s.set({ data: { kind: 'first', back: true } }); await s.go(48); const g = c._s.gone, was = c._s.die.at(); assert.equal(c.data.none, true); s.set({ data: { kind: 'first', back: true, from: at } }); assert.equal(c.data.none, false, '知道去哪儿了，不淡了'); const b = g.die.at(g.a); near(b.x, was.x, 0.01, 'x'); let last = b; for (let i = 0; i < 34; i++) { await s.go(16); const n = g.die.at(g.a); assert.ok(Math.hypot(n.x - last.x, n.y - last.y) < 70, '一格挪太远'); assert.ok(n.r <= last.r + 0.01); last = n; }
    near(last.x, 41.5, 1, 'x'); near(last.y, 627.5, 1, 'y'); near(last.r, 14, 1, '大小'); s.set({ data: { kind: 'first', back: true, from: { x: 300, y: 1, w: 35 } } }); await s.go(200); assert.ok(!c._s); assert.equal(s.left(), 0); s.detach();
  } finally { s.w.end(); }
});
test('缩回去照网页：420 毫秒，慢起慢停；100、300 毫秒时两颗多大和网页差不过 1 像素', async () => {
  const s = shell({ name: 'mid-win', props: { data: { kind: 'mid', from: FROM } } }), c = s.c; try {
    await s.until('wait'); await s.go(900); const a = c._s.die.at(), b = c._s.rival.at(); s.set({ data: { kind: 'mid', from: FROM, back: true } }); let t = 0; const g = c._s.gone, end = FROM.w * 66 / 140 * 0.85; for (const at of [96, 304, 432]) { await s.go(at - t); t = at; const u = Math.min(1, at / 420), e = u * u * (3 - 2 * u); near(g.die.at(g.a).r, a.r + (end - a.r) * e, 1, at + ' 毫秒'); near(c._s.rival.at().r, b.r, 0.01, '它那颗'); }
    await s.go(300); s.detach();
  } finally { s.w.end(); }
});
