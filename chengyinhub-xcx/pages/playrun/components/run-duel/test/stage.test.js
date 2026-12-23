'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { rig, canvas } = require('./rig.js'), { seed } = require('../../run-die/test/help.js'), { createServer, CASES } = require('../demo.js'), { layout } = require('../engine/bubble.js');
seed(3);
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], left = c => Object.values(c.live).reduce((a, b) => a + b, 0);
const deal = (name, o) => { const c = Object.assign({}, CASES[name], o && o.case), v = createServer(c), x = rig(Object.assign({ kind: c.kind, run: v.state(), net: (t, p) => ({ ms: 200, run: v.act(t, p) }) }, o)); x.v = v; return x; };
/* 走到某一步停下 */
const to = async (x, st) => { await x.until('wait'); if (st === 'wait') return; x.s.flow.cast([0.2, -1.2]); if (st === 'net') return x.go(60); await x.until(st); if (st === 'roll' || st === 'show') await x.go(300); };
const finish = async x => { for (let i = 0; i < 4 && x.s.flow.st !== 'done'; i++) { await x.until(['ask', 'done', 'wait']); if (x.s.flow.st === 'ask') { await x.go(32); x.s.flow.accept(); } else if (x.s.flow.st === 'wait') x.s.flow.cast([0, -1]); await x.go(16); } await x.until('done'); };

test('落定到能点下一步 ≤ 4000 毫秒：每种结局、四套主题，真的骰子真的输赢', async t => {
  const rows = []; for (const k of Object.keys(CASES)) { const look = LOOKS[rows.length % 4], x = deal(k, { look }); await x.until('wait'); x.s.flow.cast([0.2, -1.2]); await x.until(['ask', 'done']); const ms = x.clock.now() - x.s.flow.landed; rows.push(`${k} ${Math.round(ms)}`); assert.ok(ms <= 4000, k + ' ' + ms); x.free(); }
  t.diagnostic(rows.join('，'));
});
test('赢了画面上亮满要够的格数：结尾要 22，掷出 20 也亮 22 格', async () => {
  for (const [k, n] of [['end-20', 22], ['end-win', 22], ['mid-win', 16], ['mid-20', 16], ['first-20', 11], ['end-lose', null]]) {
    const x = deal(k); await to(x, 'show'); let top = 0; const w = x.wins[0]; for (let i = 0; i < 200 && x.s.flow.st === 'show'; i++) { top = Math.max(top, w.state.head); await x.go(16); } const want = n === null ? x.s.flow.cur.total : n; assert.ok(Math.floor(top + 0.02) === want, `${k} 亮了 ${top}，要 ${want}`); x.free();
  }
});
test('每一步都能随时收掉：图层、程序、着色器、缓冲、贴图、钟全还回去；连着三十局不涨', async () => {
  for (const st of ['in', 'wait', 'net', 'roll', 'sum', 'show', 'ask']) { const x = deal('mid-again', { look: LOOKS[st.length % 4] }); if (st === 'in') await x.go(48); else await to(x, st); assert.equal(x.s.flow.st, st); assert.ok(left(x.cv) > 0); const size = x.s.scene; x.free(); assert.equal(left(x.cv), 0, st); assert.deepEqual(size.size, { layers: 0, owned: 0 }); assert.equal(x.clock.size, 0, st + ' 还有没跑的帧'); const n = x.pet.log.length; await x.go(2000); assert.equal(x.pet.log.length, n); assert.equal(x.done.length, 0); }
  const cv = canvas(); let peak = 0; for (let i = 0; i < 30; i++) { const x = deal(Object.keys(CASES)[i % 19], { canvas: cv, look: LOOKS[i % 4] }); await to(x, ['wait', 'net', 'roll', 'show'][i % 4]); peak = Math.max(peak, left(cv)); x.free(); assert.equal(left(cv), 0); } assert.ok(peak < 60, '同时用了 ' + peak);
});
test('画布上下文丢了：每一步都接着走，换上新画布变回立体的，旧的新的都还干净，只报一次 done，不多发请求', async () => {
  for (const st of ['in', 'wait', 'net', 'roll', 'sum', 'show', 'ask']) for (const held of st === 'wait' ? [false, true] : [false]) {
    const tag = st + (held ? ' 拎着' : ''), c = CASES['mid-again'], v = createServer(c), y = rig({ kind: 'mid', run: v.state(), net: (t, p) => ({ ms: 400, run: v.act(t, p) }) });
    if (st === 'in') await y.go(48); else await to(y, st); if (held) { y.s.hand.down(y.s.die.at()); await y.go(100); }
    y.cv.lost = true; await y.go(32); assert.equal(y.s.flat, true, tag + ' 先用平面的'); assert.equal(y.flat, true); assert.equal(left(y.cv), 0, tag);
    if (held) { assert.equal(y.s.flow.held, true); y.s.hand.up(false); }
    const fresh = canvas(); y.s.revive(fresh); if (st === 'wait' && !held) { await y.go(32); assert.equal(y.s.flat, false, tag + ' 换回立体'); assert.equal(y.flat, false); assert.ok(left(fresh) > 0); }
    await finish(y); await y.go(500); assert.equal(y.done.length, 1, tag); const kinds = y.sent.map(q => q[1]).filter(k => k !== 'refresh'); assert.equal(new Set(kinds).size, kinds.length, tag + kinds); assert.equal(y.done[0][1].total, v.raw.mid.total); assert.equal(y.s.flat, false); y.free(); assert.equal(left(fresh), 0);
  }
});
test('切后台：没松手的放回手里，不发请求；回来能接着扔、接着演', async () => {
  const x = deal('mid-win'); await to(x, 'wait'); const c = x.s.die.at(); x.s.hand.down(c); x.s.hand.move({ x: c.x + 40, y: c.y - 120 }); await x.go(200); assert.equal(x.s.flow.held, true); x.s.stop(); assert.equal(x.clock.size, 0, '后台不许有帧在跑'); assert.equal(x.sent.length, 0); assert.equal(x.s.flow.st, 'wait'); await x.go(3000); x.s.start(); await x.go(1500); assert.ok(Math.abs(x.s.die.at().x - c.x) < 1); assert.equal(x.sent.length, 0); x.s.hand.up(false); assert.equal(x.sent.length, 0);
  x.s.flow.cast([0, -1]); await x.go(1200); x.s.stop(); await x.go(20000); x.s.start(); await x.until('done'); assert.equal(x.done.length, 1); assert.equal(x.sent.length, 1); x.free();
  const y = deal('mid-win'); await to(y, 'wait'); y.s.hand.down(y.s.die.at()); await y.go(100); y.s.hand.up(true); await y.go(32); assert.equal(y.sent.length, 0); assert.equal(y.view.hand, true); y.free();
});
test('示范只有 core/nudge.js 一套：进来一次，五秒没动再一次；拎着不示范；扔了就没了', async () => {
  const x = deal('mid-win', { case: { stat: { hp: 4, sta: 5, luck: 0 } } }); await to(x, 'wait'); const ups = async ms => { const at = []; let was = false; for (let t = 0; t < ms; t += 16) { await x.go(16); const on = x.s.die.state === 'idle' && x.s.die.pos.y > x.s.die.r + 0.8; if (on && !was) at.push(t); was = on; } return at; };
  const a = await ups(8000); assert.equal(a.length, 2, a.join()); assert.ok(a[0] < 1200); assert.ok(a[1] - a[0] >= 5000 && a[1] - a[0] < 6200); x.s.hand.down(x.s.die.at()); await x.go(6500); x.s.hand.up(true); assert.equal((await ups(4500)).length, 0, '放回去重新数五秒'); assert.equal((await ups(2000)).length, 1); x.free();
  const y = deal('mid-again'); await to(y, 'ask'); const seen = []; for (let t = 0; t < 7600; t += 16) { await y.go(16); if (y.view.askHint && seen[seen.length - 1] !== y.view.askHint) seen.push(y.view.askHint); } assert.deepEqual(seen, ['a', 'b']); y.free();
  const z = deal('mid-win', { reduced: true }); await to(z, 'wait'); const p = z.s.die.pos.y; await z.go(1200); assert.equal(z.s.die.pos.y, p); assert.ok(z.s.die.body.U.heat > 0.5, '亮着等'); assert.equal(z.view.hand, true); z.free();
});
test('画字的小画布建不出来：换平面骰子，数字一定在；纸本自带数字，还是立体的；没有显卡也一样走完', async () => {
  for (const [look, o, flat] of [['stardust', { pen: false }, true], ['survival', { pen: false }, true], ['cyber', { pen: false }, true], ['paper', { pen: false }, false], ['stardust', { gl: false }, true], ['paper', { gl: false }, true]]) {
    const x = deal('mid-win', Object.assign({ look }, o)); await to(x, 'wait'); await x.go(50); assert.equal(x.s.flat, flat, look); if (flat) { assert.match(x.view.flatA, /^[a-z]*\|\d+\|/); assert.match(x.view.flatB, /\|16\|/); } x.s.flow.cast([0, -1]); await x.until('done'); await x.go(32); if (flat) assert.match(x.view.flatA, /\|26\|/); x.free();
  }
  const { fill } = require('../../run-die/engine/digits.js'); for (let n = 1; n <= 26; n++) { const a = fill(String(n), 128, 160, { size: 122, sx: 0.9, by: 116, fat: 5 }); assert.ok(a.reduce((q, v) => q + v, 0) > 500, '数字 ' + n + ' 是空的'); }
});
test('长台词：任何宽度都不盖住宠物的脸、它的骰子、你的骰子；最多四行；不出屏、不碰胶囊', async () => {
  const T = ['才 3？', '等等……', '那边好像有东西，要不要看看？', '绵绵说那边好像有东西，灯一亮一灭的，要不要一起过去看看究竟是谁落下的？', '最后一次了。这回你要是再输给我，可得把那张船票拿出来，咱们一起把它还给一直在等的那个人，好不好？', 'I found something over there, shall we go and take a look at it together?'];
  const rows = []; for (const [W, H, top] of [[320, 568, 24], [360, 640, 28], [375, 667, 24], [390, 844, 51], [430, 932, 63]]) for (const text of T) for (const k of ['mid-again', 'end-win', 'first-win']) {
    const cap = { left: W - 97, bottom: top + 36 }, x = deal(k, { W, H, top, cap }); await to(x, 'wait'); x.s.ui.say(text, 0); await x.go(600);
    const check = tag => { const b = x.s.ui.bub, p = x.pet.box(), m = `${W} ${k} ${tag}「${text.slice(0, 8)}」${JSON.stringify(b)}`; assert.ok(b.lines.length <= 4, m); assert.equal(b.lines.join('').replace(/…$/, '').length > 0, true); assert.ok(b.lines.join('') === text, '字不全 ' + m); const r = { l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y, b: b.y + b.h }; assert.ok(r.b <= p.top - 11.9, '盖脸 ' + m); assert.ok(r.t >= top - 4, '顶出去了 ' + m); assert.ok(r.l >= 13.5 && r.r <= W - 13.5, m); if (r.t < cap.bottom) assert.ok(r.r <= cap.left, '压胶囊 ' + m);
      for (const d of [x.s.die.at(), x.s.rival.at()]) { const nx = Math.max(r.l, Math.min(d.x, r.r)), ny = Math.max(r.t, Math.min(d.y, r.b)); assert.ok(Math.hypot(nx - d.x, ny - d.y) >= d.r, '盖骰子 ' + m); } if (k === 'mid-again') rows.push(b.size); };
    check('等你扔'); if (k === 'mid-again') { x.s.ui.say(''); x.s.flow.cast([0, -1]); await x.until('ask'); await x.go(4500); x.s.ui.say(text, 0); await x.go(100); check('走过来'); } x.free();
  }
  assert.equal(layout('等等……', { W: 390, bottom: 200, top: 20 }).size, 16); assert.ok(Math.min(...rows) >= 10);
});
test('盖在上面的组件：镜头、宠物、骰子都叫得动；扔、落、收从外面叫不动', async () => {
  const x = deal('first-win'); await to(x, 'wait'); x.s.flow.cast([0, -1]); await x.until('done'); await x.go(400); const g = x.s.geo(); assert.ok(g.die.r > 0 && g.rival.r > 0 && g.pet.h > 0); x.s.cue('cam', 'to', [{ dz: -4, dx: 0 }]); await x.go(1500); assert.ok(x.s.scene.view.dz < -3.8); x.s.cue('pet', 'place', [{ d: 20, x: 1 }]); const p = x.pet.at(); await x.go(500); assert.deepEqual(x.pet.at(), p, '做完以后不许自己走回去'); x.s.cue('die', 'face', ['15']); assert.equal(x.s.cue('die', 'throw', [[0, 0]]), undefined); assert.equal(x.done.length, 1); x.free();
});
test('脚下那摊光跟着骰子走，磕地荡一圈；减弱动态不荡', async () => {
  for (const reduced of [false, true]) { const x = deal('mid-win', { reduced }); await to(x, 'wait'); x.s.flow.cast([0, -1]); await x.until('done'); const L = x.pet.log.map(q => q[0]); assert.ok(L.includes('glow')); assert.equal(L.includes('ripple'), !reduced); x.pet.log.filter(q => q[0] === 'glow' || q[0] === 'ripple').forEach(q => { const p = q[1].die || q[1]; assert.ok(Number.isFinite(p.x) && Number.isFinite(p.near)); }); x.free(); }
});
