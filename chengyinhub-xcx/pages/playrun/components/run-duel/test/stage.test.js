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
test('赢了那条光走满要够的点数：结尾要 22，掷出 20 也走满 22；多几点也不冲过头；输了走到自己的点数', async () => {
  for (const [k, n] of [['end-20', 22], ['end-win', 22], ['mid-win', 16], ['mid-20', 16], ['first-20', 11], ['end-lose', null]]) {
    const x = deal(k); await to(x, 'net'); await x.until('show'); let top = 0; const w = x.wins[0]; for (let i = 0; i < 200 && x.s.flow.st === 'show'; i++) { top = Math.max(top, w.state.head); await x.go(16); } const c = x.s.flow.cur, want = n === null ? c.total : n; assert.ok(Math.floor(top + 0.02) === want, `${k} 走了 ${top}，要 ${want}`); x.free();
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
test('示范只有 core/nudge.js 一套：进来一次，几秒没动再一次，最多两次；碰过就再也不出', async () => {
  const x = deal('mid-win', { case: { stat: { hp: 4, sta: 5, luck: 0 } } }); await to(x, 'wait'); const ups = async ms => { const at = []; let was = false; for (let t = 0; t < ms; t += 16) { await x.go(16); const on = x.s.die.state === 'idle' && x.s.die.pos.y > x.s.die.r + 0.8; if (on && !was) at.push(t); was = on; } return at; };
  const a = await ups(14000); assert.equal(a.length, 2, a.join()); assert.ok(a[0] < 1200); assert.ok(a[1] - a[0] >= 5000 && a[1] - a[0] < 6200); x.s.hand.down(x.s.die.at()); await x.go(6500); x.s.hand.up(true); assert.equal((await ups(8000)).length, 0, '碰过就不出了'); x.free();
  const y = deal('mid-again'); await to(y, 'ask'); const seen = []; for (let t = 0; t < 7600; t += 16) { await y.go(16); if ((y.view.askHint || seen.length) && seen[seen.length - 1] !== y.view.askHint) seen.push(y.view.askHint); } assert.deepEqual(seen, ['go', '', 'go'], '亮一圈、收好、五秒后再亮一圈'); y.free();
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
    const check = tag => { const b = x.s.ui.bub, p = x.pet.box(), m = `${W} ${k} ${tag}「${text.slice(0, 8)}」${JSON.stringify(b)}`; assert.ok(b.lines.length <= 4, m); assert.equal(b.lines.join('').replace(/…$/, '').length > 0, true); assert.ok((b.lines.join('') + b.rest).replace(/ /g, '') === text.replace(/ /g, ''), '字不全 ' + m); assert.ok(b.size >= 13, '字太小 ' + m); const r = { l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y, b: b.y + b.h }; assert.ok(r.b <= p.top - 11.9, '盖脸 ' + m); assert.ok(r.t >= top - 4, '顶出去了 ' + m); assert.ok(r.l >= 13.5 && r.r <= W - 13.5, m); if (r.t < cap.bottom) assert.ok(r.r <= cap.left, '压胶囊 ' + m);
      for (const d of [x.s.die.at(), x.s.rival.at()]) { const nx = Math.max(r.l, Math.min(d.x, r.r)), ny = Math.max(r.t, Math.min(d.y, r.b)); assert.ok(Math.hypot(nx - d.x, ny - d.y) >= d.r, '盖骰子 ' + m); } if (k === 'mid-again') rows.push(b.size); };
    check('等你扔'); if (k === 'mid-again') { x.s.ui.say(''); x.s.flow.cast([0, -1]); await x.until('ask'); await x.go(4500); x.s.ui.say(text, 0); await x.go(100); check('走过来'); } x.free();
  }
  assert.equal(layout('等等……', { W: 390, bottom: 200, top: 20 }).size, 16); assert.ok(Math.min(...rows) >= 13);
});
test('盖在上面的组件：镜头、宠物、骰子都叫得动；扔、落、收从外面叫不动', async () => {
  const x = deal('first-win'); await to(x, 'wait'); x.s.flow.cast([0, -1]); await x.until('done'); await x.go(400); const g = x.s.geo(); assert.ok(g.die.r > 0 && g.rival.r > 0 && g.pet.h > 0); x.s.cue('cam', 'to', [{ dz: -4, dx: 0 }]); await x.go(1500); assert.ok(x.s.scene.view.dz < -3.8); x.s.cue('pet', 'place', [{ d: 20, x: 1 }]); const p = x.pet.at(); await x.go(500); assert.deepEqual(x.pet.at(), p, '做完以后不许自己走回去'); x.s.cue('die', 'face', ['15']); assert.equal(x.s.cue('die', 'throw', [[0, 0]]), undefined); assert.equal(x.done.length, 1); x.free();
});
test('脚下那摊光跟着骰子走，磕地荡一圈；减弱动态不荡', async () => {
  for (const reduced of [false, true]) { const x = deal('mid-win', { reduced }); await to(x, 'wait'); x.s.flow.cast([0, -1]); await x.until('done'); const L = x.pet.log.map(q => q[0]); assert.ok(L.includes('glow')); assert.equal(L.includes('ripple'), !reduced); x.pet.log.filter(q => q[0] === 'glow' || q[0] === 'ripple').forEach(q => { const p = q[1].die || q[1]; assert.ok(Number.isFinite(p.x) && Number.isFinite(p.near)); }); x.free(); }
});

/* 输赢那段的替身：照说好的，交接时刻叫一次 onHand，余光演到 tail 才算完 */
const handWin = (hand, tail, free = 0) => q => {
  let t = 0, res, over = false, told = false; const tell = () => { if (!told && q.next) { told = true; q.onHand(); } }, end = () => { if (over) return; over = true; tell(); res(); }, L = q.scene.add({ z: 9, step(dt) { t += dt * 1000; if (t >= hand) tell(); if (t >= tail) end(); }, draw() {}, free() {} }), promise = new Promise(r => { res = r; });
  return { promise, q, left: 0, skip: end, tap() { if (t < free) return false; end(); return true; }, leave() { this.left++; q.scene.remove(L); }, free() { over = true; q.scene.remove(L); }, state: {} };
};
test('递线索和余光一起演：onHand 一到就报 done，只报一次；一开始递就收灯，和网页同一刻', async () => {
  for (const reduced of [false, true]) {
    const x = deal('first-20', { playWin: handWin(1500, 2600), reduced }); await to(x, 'show'); const w = x.wins[0]; assert.equal(w.q.next, 1264); await x.until('done'); const at = x.clock.now(); assert.equal(x.done.length, 1); assert.equal(w.left, 1, '开始递纸条，大灯就收，只剩骰子自己那摊光'); assert.ok(at - x.s.flow.landed + 1264 <= 4000, String(at - x.s.flow.landed));
    const n = x.pet.log.length; await x.go(800); assert.equal(x.pet.log.slice(n).filter(q => /^(act|pose|hop|squash)$/.test(q[0])).length, 0, '交接以后不再动宠物'); x.s.cue('pet', 'act', ['sad']); assert.equal(x.pet.log.filter(q => q[0] === 'act').pop()[1], 'sad'); await x.go(1500); assert.equal(w.left, 1); assert.equal(x.done.length, 1); x.free();
  }
});
test('退出再进来：开局的两颗不再摆出来；路上那次骰子上写的是服务器给的数，不是幸运', async () => {
  for (const [name, act, want] of [['first-win', ['roll', { at: 'start' }], d => d.n], ['mid-again', ['roll', { at: 'mid' }], d => d.total]]) {
    const c = CASES[name], v = createServer(c); v.act(...act); const run = v.state(), d = c.kind === 'first' ? run.start : run.mid, x = rig({ kind: c.kind, run, net: () => ({ ms: 200, run }) }), said = []; const die = x.s.die, face = die.face; die.face = (t, q) => { said.push(t); return face.call(die, t, q); };
    await x.go(400); assert.ok(d && d.n, name + ' 服务器没掷'); if (c.kind === 'first') { const on = k => (k.flat || k.body).visible; assert.equal(on(x.s.die), false, '你那颗'); assert.equal(on(x.s.rival), false, '它那颗'); assert.equal(x.s.flow.result.resumed, true); x.free(); continue; } assert.equal(said.filter(t => t !== null).pop(), String(want(d)), name); x.free();
  }
});
test('光放开以前点了不算，整段输赢照样演；放开以后点一下才往下走', async () => {
  const x = deal('mid-win', { playWin: handWin(300, 1500, 900) }); await to(x, 'show'); const w = x.wins[0], tapAt = () => x.s.hand.down({ x: 5, y: 5 });
  await x.go(400); tapAt(); tapAt(); await x.go(100); assert.equal(x.s.flow.st, 'show', '光还在路上，点了没用'); assert.equal(x.done.length, 0);
  await x.go(500); tapAt(); await x.until('done'); assert.equal(x.done.length, 1); assert.equal(x.wins.length, 1); assert.ok(w); x.free();
});
test('没有线索、没过、不是开局：next 是 0，和以前一样等它演完', async () => {
  for (const [k, o] of [['first-lose', {}], ['mid-win', {}], ['end-win', {}]]) { const x = deal(k, Object.assign({ playWin: handWin(300, 900) }, o)); await to(x, 'show'); const w = x.wins[0]; assert.equal(w.q.next, 0, k); await x.go(400); assert.equal(x.s.flow.st, 'show', k); await x.until('done'); assert.equal(x.done.length, 1); x.free(); }
});
test('刚交接：点一下快进、切后台、断网重读、画布丢了、直接拆掉，都只报一次 done，东西还干净', async () => {
  for (const how of ['tap', 'back', 'net', 'lost', 'free']) {
    const x = deal('first-win', { playWin: handWin(1200, 2600) }); await to(x, 'show'); const w = x.wins[0];
    if (how === 'tap') { x.s.hand.down({ x: 5, y: 5 }); await x.go(600); assert.equal(x.done.length, 0, '大字至少留 0.6 秒'); await x.go(480); assert.equal(x.done.length, 1, '大字退完马上交接'); } else await x.until('done');
    if (how === 'back') { x.s.stop(); await x.go(5000); assert.equal(w.left, 1); x.s.start(); }
    if (how === 'net') { x.s.flow.fail('NET'); x.s.flow.receive(x.v.state()); }
    if (how === 'lost') { x.cv.lost = true; await x.go(32); assert.equal(x.s.flat, true); }
    if (how === 'free') { x.free(); await x.go(3000); assert.equal(x.done.length, 1); assert.equal(left(x.cv), 0); assert.equal(x.clock.size, 0); continue; }
    await x.go(3000); assert.equal(x.done.length, 1, how); if (how !== 'lost') assert.equal(w.left, 1, how); x.free(); assert.equal(left(x.cv), 0, how);
  }
});
test('盖在上面的组件挪镜头：to 是挪到，by 是再挪；dz 负的往后退，骰子和它那颗都变小变高', async () => {
  const x = deal('first-win', { W: 320, H: 568 }); await to(x, 'wait'); const a = x.s.die.at(), v = x.s.scene.view; x.s.cue('cam', 'to', [{ dz: -8, dx: 0 }]); await x.go(1500); const b = x.s.die.at(); assert.ok(Math.abs(v.dz + 8) < 0.1); assert.ok(b.r < a.r && b.y < a.y); x.s.cue('cam', 'by', [{ dz: -2, dx: 1 }]); await x.go(1500); assert.ok(Math.abs(v.dz + 10) < 0.1 && Math.abs(v.dx - 1) < 0.1); x.s.cue('cam', 'to', [{}]); await x.go(1500); assert.ok(Math.abs(x.s.die.at().r - a.r) < 0.5); x.free();
});
test('重掷：灯亮到幸运烧完才收；道具从飞到的地方一样一样退回原位；它走到跟前以后每 1.5 秒动一下', async () => {
  const x = deal('mid-again'); await to(x, 'ask'); const w = x.wins[0]; await x.go(7000); const n = x.pet.log.length; await x.go(3100); assert.equal(x.pet.log.slice(n).filter(q => q[0] === 'act').length, 2); assert.ok(x.view.used.every(Boolean)); x.s.flow.again(); await x.go(32); assert.ok(x.view.used.every(u => !u)); assert.ok(x.view.fly.every(s => /translate/.test(s)), '还在半路'); assert.equal(x.s.flow.st, 'in'); await x.until('wait'); await x.go(600); assert.ok(x.view.fly.every(s => s === '')); assert.ok(w); x.free();
});
test('照原型：宠物的动作到点不自己回待机，拎起来也不插一下待机；再掷不动幸运，骰子转到幸运那一面就停着；旧后端烧完才转回 20', async () => {
  for (const old of [false, true]) { const x = deal('mid-again', { case: { old } }), acts = () => x.pet.log.filter(q => q[0] === 'act'); await to(x, 'wait'); x.s.hand.down(x.s.die.at()); await x.go(100); x.s.hand.up(false);
  assert.ok(acts().length > 0); assert.ok(acts().every(q => q[2] === undefined), '不给组件时长'); assert.ok(!acts().some(q => q[1] === 'idle'), '没插待机');
  await x.until('ask'); await x.go(100); const turns = [], turn = x.s.die.turn; x.s.die.turn = (n, q) => { turns.push(n); return turn(n, q); }; x.s.flow.again(); await x.until('wait'); await x.go(900); assert.deepEqual(turns, old ? [3, 0] : [3]); x.free(); }
});
test('快停的时候镜头往前压，不往旁边偏', async () => {
  const x = deal('mid-win'); await to(x, 'wait'); const v = x.s.scene.view; x.s.flow.cast([0, -1]); let z = 0, side = 0;
  for (let i = 0; i < 400 && /^(wait|net|roll)$/.test(x.s.flow.st); i++) { await x.go(16); if (!/^(net|roll)$/.test(x.s.flow.st)) break; z = Math.max(z, v.dz); side = Math.max(side, Math.abs(v.dx)); } assert.ok(z > 0.1, 'dz ' + z); assert.ok(side < 1e-9, 'dx ' + side); x.free();
});
test('快停的时候镜头往前压，不往旁边挪', async () => {
  const x = deal('mid-near'); await to(x, 'net'); let dz = 0, dx = 0; for (let i = 0; i < 400 && !/sum|show/.test(x.s.flow.st); i++) { await x.go(16); const v = x.s.scene.view; dz = Math.max(dz, v.dz); dx = Math.max(dx, Math.abs(v.dx)); } assert.ok(dz > 0.02, '没往前压 ' + dz); assert.ok(dx < 1e-6, '往旁边挪了 ' + dx); x.free();
});
test('输赢那段地面由这边带着画：一帧正好一次，切出去回来接着画，收场把循环还给它', () => {
  const { petPort } = require('../engine/pet-port.js'); let n = 0, resumed = 0; const rests = [], view = { W: 390, H: 844, Y: r => 200 + 494 * r, proj: () => ({ x: 0, y: 300 }), f: 603, dz: 0, dx: 0 };
  const comp = { _cv: {}, _ctx: {}, _s: { st: { name: 'cheer', frame: 3, flip: false }, body: { squash: 0, lean: 0 }, resume() { resumed++; } }, _frame() { n++; }, rest(on) { rests.push(on); }, box: () => ({ h: 1 }), at: () => ({ near: 0.35 }) }, p = petPort(view, comp, () => {});
  p.sync(); assert.equal(n, 0); p.lead(true); p.lead(true); for (let i = 0; i < 5; i++) { p.drawn(); p.drawn(); p.sync(); p.next(); } assert.equal(n, 5); assert.equal(resumed, 5); comp._hid = true; p.sync(); assert.equal(n, 5); comp._hid = false; p.sync(); assert.equal(n, 6); p.lead(false); p.next(); p.sync(); assert.equal(n, 6); assert.deepEqual(rests, [true, false]);
});
test('骰子磕地荡一圈：照它掉得多快算，慢的不算，只在滚的时候', () => {
  const { createLamp } = require('../engine/lamp.js'), hits = [], pet = { ripple: q => hits.push(+q.v.toFixed(2)), toGround: () => ({ x: 0, near: 0.5 }), glow() {} }, run = (ys, on, still) => { hits.length = 0; const l = createLamp({ pet, ground: {}, still }); ys.forEach(y => l.fall(0.016, { x: 0, y, z: -20 }, on)); return hits.slice(); };
  assert.deepEqual(run([5, 4.8, 4.6, 4.7, 4.9], true), [0.52]); assert.deepEqual(run([5, 4.97, 4.94, 5], true), [], '每秒不到两个半'); assert.deepEqual(run([5, 4.95, 4.9, 5], true), [0.25], '最淡 .25'); assert.deepEqual(run([5, 4, 3, 5], true), [1]); assert.deepEqual(run([5, 4.8, 4.6, 4.7], false), []); assert.deepEqual(run([5, 4.8, 4.6, 4.7], true, true), []);
});
test('进场时骰子花那一头朝着你，轮到你掷才转到幸运那一面；读它多亮只多画一遍', async () => {
  const { capPose } = require('../../run-die/engine/geom.js'), x = deal('mid-win'), q = x.s.die.body.q.slice(); assert.deepEqual(q, capPose(0)); const S = x.s.scene, { draw, tick } = S; let n = 0; S.draw = () => { n++; draw(); }; S.tick = ms => { n--; tick(ms); }; await to(x, 'wait'); await x.go(900); assert.notDeepEqual(x.s.die.body.q, q); assert.equal(n, 1); x.s.free();
});
test('分点那屏：die.smash 你那颗当场没了、脚下那摊也收；rival.vanish 在三百毫秒里缩没，给 0 立刻没；平面的也一样，换画布不冒回来', async () => {
  for (const o of [{}, { gl: false }, { reduced: true }]) {
    const x = deal('first-win', o); await to(x, 'wait'); x.s.flow.cast([0, -1]); await x.until('done'); await x.go(600); const on = k => (k.flat || k.body).visible; assert.ok(on(x.s.die) && on(x.s.rival));
    x.s.cue('rival', 'vanish', [300]); x.s.cue('die', 'smash'); x.s.cue('die', 'smash'); assert.equal(on(x.s.die), false, '当场'); if (!o.reduced) { await x.go(200); assert.equal(on(x.s.rival), true, '还在缩'); await x.go(200); } assert.equal(on(x.s.rival), false); assert.ok(x.s.geo().die.r > 0, '位置还问得到');
    if (o.gl !== false && !o.reduced) { x.s.revive(canvas()); await x.go(200); assert.equal(on(x.s.die), false); assert.equal(on(x.s.rival), false); } x.free();
  }
  const y = deal('first-win'); await to(y, 'wait'); y.s.cue('rival', 'vanish', [0]); assert.equal(y.s.rival.body.visible, false); y.free();
});
test('进场盖着：步子照走、画布一格不多画，骰子亮暗趁盖着量完；掀开那一下补画，之后一格一画', async () => {
  const x = deal('first-win'); let n = 0; x.s.scene.add({ z: 99, draw() { n++; }, free() {} });
  x.s.veil(true); await x.go(300); assert.ok(n <= 2, '盖着还画了 ' + n); await to(x, 'wait'); await x.go(900); assert.equal(x.s.flow.st, 'wait', '盖着也走到能掷'); const m = n; await x.go(300); assert.equal(n, m, '量完就不画了');
  x.s.veil(false); assert.equal(n, m + 1, '掀开当场补一格'); await x.go(160); assert.ok(n >= m + 9, '掀开以后照常画'); x.free();
});
