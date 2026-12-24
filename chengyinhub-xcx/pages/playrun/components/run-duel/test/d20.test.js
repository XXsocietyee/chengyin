/* 旧 d20 的六样和「差一点花幸运」。点数全听假服务器；每一条要么有反例，要么把不该发生的数清楚 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { createServer, CASES, MORE } = require('../demo.js'), { sim } = require('./sim.js'), { rig } = require('./rig.js'), F = require('../engine/fields.js'), { seed, shown } = require('../../run-die/test/help.js'), { textOf } = require('../../run-win/engine/word.js');
seed(4);
const flow = (c, o) => { const server = createServer(c), s = sim(Object.assign({ kind: c.kind, server }, o)); s.server = server; s.flow.open(server.state()); return s; };
const thrown = (c, o) => { const s = flow(c, o); s.until('wait'); s.flow.cast([0, -1]); return s; };
const deal = (c, o) => { const v = createServer(c), x = rig(Object.assign({ kind: c.kind, run: v.state(), net: (t, p) => ({ ms: 200, run: v.act(t, p) }) }, o)); x.v = v; return x; };
const acts = s => s.sent.map(q => q.type), faces = s => s.of('die', 'face').map(q => +q.a[0]);
const seqs = s => { const act = s.server.act, list = []; s.server.act = (t, p) => { if (t === 'nudge') list.push(p.seq); return act(t, p); }; return list; };

/* ---------- 1 掷之前的原因 ---------- */
test('原因：label 原样，最多两样，挑绝对值大的；加的减的看符号和实心空心；两颗的原因另写一行', () => {
  const b = (n, label, k) => ({ k: k || 'mod', n, label }), say = q => F.tell(q).map(l => l.t + l.n + (l.up ? '实' : '空'));
  assert.deepEqual(say({ bonus: [b(1, '甲'), b(-2, '乙'), { k: 'hp', n: 1 }, b(3, '丙', 'thought')], mode: '', why: '' }), ['丙+3实', '乙−2空']);
  assert.deepEqual(say({ bonus: [b(1, '甲')], mode: 'disadvantage', why: '天黑了' }), ['甲+1实', '天黑了↓空']); assert.deepEqual(say({ bonus: [{ k: 'hp', n: 1 }], mode: '', why: '' }), []); assert.deepEqual(F.tell(null), []);
});
test('原因：轮到你才出，掷出去就收；断网回手里再出；再掷的时候照旧有；字的框在宠物右边、它那颗上面，不碰气泡和你那颗', async () => {
  for (const [W, H] of [[320, 568], [390, 844]]) for (const reduced of [false, true]) {
    const x = deal(MORE['原因多'], { W, H, reduced, top: 24, cap: { left: W - 97, bottom: 60 } }); await x.go(32); assert.ok(!x.view.whyOn); await x.until('wait'); await x.go(900); assert.equal(x.view.whyOn, true); assert.equal(x.view.why.length, 3);
    const bottom = H - parseFloat(/bottom:([\d.]+)px/.exec(x.view.whyStyle)[1]), top = bottom - 3 * 28, left = W - 14 - W * .36, v = x.s.rival.at(), u = x.s.ui.bub, mine = [x.s.die.at(), x.s.die.mate.at()]; assert.ok(bottom <= v.y - v.r, '压到它那颗'); assert.ok(u.y + u.h <= top || u.x + u.w / 2 <= left, `压到气泡 ${W} ${u.y + u.h} ${top}`); mine.forEach(c => assert.ok(c.y - c.r > bottom, '压到你那颗'));
    x.s.flow.cast([0, -1]); await x.go(32); assert.equal(x.view.whyOn, false); x.free();
  }
  const s = thrown(MORE['原因'], { net: (i, k) => (k === 'roll' && !i ? { down: 1 } : { ms: 100 }) }); s.step(1200); s.until('wait'); assert.equal(s.of('ui', 'why').length, 2); s.until(['ask', 'done']);
  const g = thrown(MORE['劣势']); g.until('ask'); g.flow.again(); g.until('wait'); assert.deepEqual(g.of('ui', 'why').pop().a[0], g.of('ui', 'why')[0].a[0]);
});
test('原因只有一两行：往上让开它说话时伸出来的手，照样不碰气泡', async () => {
  const bottom = x => x.H - parseFloat(/bottom:([\d.]+)px/.exec(x.view.whyStyle)[1]);
  for (const [W, H] of [[320, 568], [390, 844]]) for (const [k, n] of [['优势', 2], ['原因', 2], ['一行', 1]]) {
    const x = deal(k === '一行' ? { ...MORE['优势'], extra: [] } : MORE[k], { W, H, top: 24, cap: { left: W - 97, bottom: 60 } }); await x.until('wait'); await x.go(900); assert.equal(x.view.why.length, n);
    const v = x.s.rival.at(), u = x.s.ui.bub, up = v.y - v.r - bottom(x), left = W - 14 - W * .36; assert.ok(up >= (66 - 22 * n) * H / 844, `${k} ${W} 只让开 ${up}`); assert.ok(u.y + u.h <= bottom(x) - n * 28 || u.x + u.w / 2 <= left, `${k} ${W} 压到气泡`); x.free();
  }
});
test('窄屏的原因：六个字一行放得下，不把最后一个字掉下来', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '../index.wxss'), 'utf8'), size = +(/\.dz--thin \.dz__wy \{ font-size: (\d+)px/.exec(css) || [0, 15])[1]; assert.ok(320 * .36 - 6 - 13 - size >= 6 * size, `字号 ${size}`);
});
test('ahead 在最外层（真服务器）、在那一颗里（任务书）都认；最外层那份只算给现在能掷的那一颗；够了的 1、没写 why 的两颗都照服务器', () => {
  const run = createServer(MORE['优势']).state(), a = F.read(run, 'mid').ahead; assert.equal(a.mode, 'advantage'); assert.equal(F.read(run, 'mid').die, null); assert.equal(F.read(run, 'end').ahead, null); const old = Object.assign({}, run, { mid: { ahead: run.ahead } }); delete old.ahead; assert.deepEqual(F.read(old, 'mid').ahead, a); assert.equal(F.read(old, 'mid').die, null);
  assert.equal(F.readDie({ n: 1, need: 4, total: 5, ok: true, fumble: true }).fumble, false); assert.deepEqual(F.tell({ bonus: [], mode: 'advantage' }), []);
});
test('没有新字段的旧后端：没有原因、没有第二颗、没有第三个钮，发的还是原来那几样', async () => {
  for (const k of ['mid-again', 'mid-win', 'end-lose', 'first-win']) for (const old of [false, true]) { const x = deal(Object.assign({}, CASES[k], { old })); await x.until('wait'); await x.go(100); assert.deepEqual([x.view.why || [], x.view.dense, x.view.rowStyle], [[], false, '']); assert.equal(x.s.die.mate, undefined); x.s.flow.cast([0, -1]); await x.until(['ask', 'done']); await x.go(32); assert.ok(!x.view.nudge); assert.equal(x.s.flow.nudge(), false); assert.equal(x.sent.length, 1); assert.ok(!/掷出 1$/.test(x.view.big && x.view.big.s)); x.free(); }
});

/* ---------- 2 两颗 ---------- */
test('优势留大的、劣势留小的：两颗停下写着的就是 rolls；加成只飞到留下的那颗；重进照样摆两颗；三种画法都走完', async () => {
  for (const [k, n, other] of [['优势', 15, 6], ['劣势', 6, 15]]) for (const o of [{}, { reduced: true }, { gl: false }, { gl: false, W: 320, H: 568 }]) {
    const x = deal(MORE[k], o); await x.until('wait'); assert.ok(x.s.die.mate, '掷之前手里就是两颗'); x.s.flow.cast([.2, -1.3]); await x.until('sum'); const m = x.s.die.mate, tag = k + JSON.stringify(o); assert.equal(x.s.flow.cur.n, n); assert.equal(x.s.flow.cur.other, other);
    if (!x.flat) assert.deepEqual([x.s.die, m].map(q => shown(q.body, x.s.scene.view).num), [n, other], tag); await x.until(['ask', 'done']); await x.go(64); if (x.flat) assert.match(x.view.flatC, new RegExp(`\\|${other}\\|`), tag); else assert.equal(m.body.num, other);
    const a = x.s.die.at(), b = m.at(); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 1, tag); [a, b].forEach(q => assert.ok(q.x - q.r >= 4 && q.x + q.r <= x.W - 4, tag + ' 出屏 ' + q.x)); if (!x.flat && !o.reduced) assert.ok(a.y + a.r <= x.H - 144 - 14, tag + ' 压到加成那一排 ' + (a.y + a.r)); const total = x.s.flow.cur.total; assert.equal(x.s.flow.shown, total); x.free();
    if (k === '劣势') { const v = createServer(MORE[k]); v.act('roll', { at: 'mid' }); const y = rig({ kind: 'mid', run: v.state(), ...o }); await y.go(600); assert.equal(y.s.flow.st, 'ask'); assert.ok(y.s.die.mate); if (!y.flat) assert.equal(y.s.die.mate.body.num, 15); y.free(); }
  }
});
test('事先不知道是两颗、换画布、切后台、按返回：都不丢不卡，点数还是那两个；拆掉不剩东西', async () => {
  const left = c => Object.values(c.live).reduce((a, b) => a + b, 0), c = MORE['劣势'];
  { const v = createServer(c), run = v.state(); delete run.ahead; const x = rig({ kind: 'mid', run, net: (t, p) => ({ ms: 300, run: v.act(t, p) }) }); await x.until('wait'); assert.equal(x.s.die.mate, undefined); x.s.flow.cast([0, -1]); await x.until('ask'); assert.deepEqual([x.s.die, x.s.die.mate].map(q => q.body.num), [6, 15]); x.free(); assert.equal(left(x.cv), 0); }
  for (const st of ['wait', 'net', 'roll', 'sum', 'ask']) { const x = deal(c); await x.until('wait'); if (st !== 'wait') { x.s.flow.cast([0, -1]); await x.until(st); } x.cv.lost = true; await x.go(32); assert.ok(x.s.flat && x.s.die.mate, st); const fresh = x.canvas(); x.s.revive(fresh); if (st === 'wait') x.s.flow.cast([0, -1]); await x.until('ask'); await x.go(100); assert.ok(x.s.die.mate, st); assert.equal(x.sent.length, 1, st); x.free(); assert.equal(left(fresh), 0, st); }
  const y = deal(c); await y.until('wait'); y.s.flow.cast([0, -1]); await y.go(500); y.s.stop(); await y.go(9000); y.s.start(); await y.until('ask'); assert.equal(y.sent.length, 1); y.s.back({ x: 100, y: 200, w: 40 }); await y.go(900); y.free(); assert.equal(left(y.cv), 0);
});

test('放图的骰子也有两颗：抠出来的格子写着的就是 rolls，不出屏，同时用的图不超过原来的上限', async () => {
  const { deal: film, face, quiet } = require('./drawn.js'); for (const [k, n, other] of [['优势', 15, 6], ['劣势', 6, 15]]) for (const reduced of [false, true]) { const x = film(MORE[k], { by: 'film', look: 'paper', pal: 'default', reduced }); await x.until('wait'); x.s.flow.cast([.3, -1.2]); await x.until('sum'); await quiet(x); assert.equal(x.s.scene.film, true); await x.go(16); const m = x.s.die.mate; assert.equal(face(m.body), other); assert.equal(x.s.flow.cur.n, n); await x.until(['ask', 'done']); await x.go(400); [x.s.die.at(), m.at()].forEach(c => assert.ok(c.x - c.r >= 4 && c.x + c.r <= 386, k + ' 出屏')); assert.ok(x.s.scene.art.peak <= 3); x.free(); }
});

test('分高下时那条光从右边走，不从退下的那颗后面穿；反例：摆在光上的就查得出来', async () => {
  const { road } = require('../../run-win/engine/win.js'); for (const [W, H] of [[320, 568], [360, 640], [390, 844], [430, 932]]) {
    const x = deal(MORE['优势'], { W, H }); await x.until('wait'); x.s.flow.cast([.2, -1.2]); await x.until('show'); const V = x.s.scene.view, d = x.s.die, r = x.s.rival, pet = x.s.pet.here, line = road(V, [d.pos.x, d.pos.y, d.pos.z], r.body.p, [pet.x, 0, -pet.d], 16, d.at(), r.at()).dots.map(q => V.proj(...q)), clear = c => Math.min(...line.map(q => Math.hypot(q.x - c.x, q.y - c.y) - c.r));
    assert.ok(clear(x.s.die.mate.at()) > 20, W + ' ' + clear(x.s.die.mate.at())); assert.ok(clear({ x: line[9].x, y: line[9].y, r: 60 }) < 20); x.free();
  }
});

/* ---------- 3 加成那一排 ---------- */
test('扣的先走、往下掉：数字先降再升，最后对上 total；扣的那份从骰子上出发落回那一排，加的正相反', async () => {
  const s = thrown(MORE['扣']); s.until('done'); const d = s.server.raw.mid; assert.deepEqual(faces(s), [12, 13, 14, 15, 17]); assert.equal(faces(s).pop(), d.total);
  const x = deal(MORE['扣']), far = q => { const m = /translate\(([-\d.]+)px,([-\d.]+)px/.exec(q); return m ? Math.hypot(+m[1], +m[2]) : null; }, way = new Map(); await x.until('wait'); await x.go(50); assert.deepEqual(x.view.row.map(r => r.key), ['mod-', 'hp', 'thought', 'touch']); assert.deepEqual(x.view.left, [-1, 2, 1, 2]);
  x.s.flow.cast([0, -1]); await x.until('sum'); while (x.s.flow.st === 'sum') { await x.go(16); (x.view.fly || []).forEach((q, i) => { const v = far(q); if (v !== null) way.set(i, (way.get(i) || []).concat(v)); }); } assert.ok(way.get(0)[0] > way.get(0).slice(-1)[0], '扣的那份要离开骰子'); assert.ok(way.get(1)[0] < way.get(1).slice(-1)[0]); assert.ok(x.view.left.every(n => n === 0)); await x.until('done'); assert.ok(x.view.used.every(Boolean)); x.free();
});
test('扣了以后才没过、骰面本身够数：照服务器判输；合计对不上以 total 为准', () => {
  const c = Object.assign({}, MORE['扣'], { stat: { hp: 1, sta: 0, luck: 0 }, extra: [{ k: 'mod', n: -3, label: '地上有水' }], dice: [17] }), s = thrown(c); s.until('ask'); assert.deepEqual(faces(s), [14, 15]); assert.equal(s.of('win', 'play')[0].a[0].ok, false);
  const t = flow(MORE['扣']); t.until('wait'); const act = t.server.act; t.server.act = (k, p) => { const r = act(k, p); if (r.mid && r.mid.n) r.mid.total = 18; return r; }; t.flow.cast(); t.until('done'); assert.equal(t.shown, 18);
});
test('七样都有也放得下：320 宽不出屏、不叠，每样至少 44×44；三样以内一个像素不动', () => {
  const { createUi } = require('../engine/ui.js'), css = fs.readFileSync(path.join(__dirname, '../index.wxss'), 'utf8'), num = (s, k) => +new RegExp(s.replace(/\./g, '\\.') + ' \\{[^}]*?\\b' + k + ': (\\d+)px').exec(css)[1];
  const fit = (W, kinds) => { const v = {}, ui = createUi({ W, H: 568, safe: 0, look: 'paper', clock: { now: () => 0 }, icons: () => 'x', set: q => Object.assign(v, q) }); ui.row(kinds.map(k => ({ k: k.replace('-', ''), n: k.endsWith('-') ? -1 : 1 }))); ui.flush(); const z = v.rowStyle ? +/scale\(([\d.]+)/.exec(v.rowStyle)[1] : 1, w = v.row.map(r => num((v.dense ? '.dense ' : '') + '.dz__b' + (r.k === 'clue' ? '.is-clue' : ''), 'width') + (v.dense ? 0 : 12)); return { z, all: w.reduce((a, b) => a + b, 0) * z - (v.dense ? 0 : 12), w: Math.min(...w) * z, h: num(v.dense ? '.dense .dz__b' : '.dz__b', 'height') * z, x: v.bits.map(b => b.x), dense: v.dense }; };
  const all = ['mod-', 'hp', 'deed', 'clue', 'thought', 'mod', 'touch']; for (const W of [320, 390]) { const q = fit(W, all); assert.ok(q.all <= W, W + ' 出屏 ' + q.all); assert.ok(q.w >= 44 && q.h >= 44, `${W} ${q.w} ${q.h}`); q.x.reduce((a, b) => (assert.ok(b - a >= 34 * q.z), b)); }
  const n = fit(390, ['hp', 'deed', 'clue']); assert.deepEqual([n.z, n.dense], [1, false]); assert.throws(() => { const q = fit(320, all.concat('side', 'luck')); assert.ok(q.w >= 44); }, '反例：九样就放不下了，这条查得出来');
});

/* ---------- 4 掷出 1 ---------- */
test('掷出 1：磕一下歪倒，它先愣住再乐，比普通输多不到 1 秒；点一下快进；字写「掷出 1」；加成不飞；幸运盖住 1 的照样算赢', () => {
  const plain = Object.assign({}, MORE['掷出1'], { dice: [3] }), time = (c, o) => { const s = thrown(c, o); s.until('sum'); if (o && o.tap) s.flow.tap(); s.until('ask'); return [s.t - s.flow.landed, s]; };
  const [a, s] = time(MORE['掷出1']), [b] = time(plain), [c] = time(MORE['掷出1'], { tap: true }), [r, q] = time(MORE['掷出1'], { reduced: true }); assert.ok(a - b > 0 && a - b < 1000, `多了 ${a - b}`); assert.ok(a <= 4000); assert.ok(c < a - 500, '快进没用'); assert.ok(r < a); assert.equal(q.of('die', 'tip').length, 1);
  assert.equal(s.of('die', 'tip').length, 1); assert.equal(s.of('ui', 'fly').length, 0); const i = s.of('pet', 'pose').find(p => p.a[0] === 'idle' && p.t >= s.flow.landed), j = s.of('pet', 'act').find(p => p.a[0] === 'cheer'); assert.ok(i.t < j.t); const w = s.of('win', 'play')[0].a[0]; assert.deepEqual([w.ok, w.total], [false, 1]); assert.equal(textOf(Object.assign({}, s.flow.cur)).s, '掷出 1'); assert.equal(thrown(plain).of('die', 'tip').length, 0);
  const say = [].concat(...s.of('ui', 'say').map(p => p.a[0])), base = thrown(plain); base.until('ask'); assert.deepEqual([...new Set(say)], [...new Set(base.of('ui', 'say').map(p => p.a[0]))], '没有新写句子');
  const l = thrown(Object.assign({}, MORE['掷出1'], { stat: { hp: 2, sta: 4, luck: 2 } })); l.until('done'); assert.equal(l.flow.result.ok, true); assert.equal(l.of('die', 'tip').length, 0);
});

/* ---------- 5 差一点花幸运 ---------- */
test('补点：没够停在这一屏接着点，够了马上演赢；合计听服务器的；号从 0 数上去', () => {
  for (const reduced of [false, true]) { const s = thrown(MORE['差一点'], { reduced }), n = seqs(s); s.until('ask'); assert.deepEqual(s.of('ui', 'ask').pop().a, [2, true, 3]); assert.equal(s.flow.nudge(), true); s.step(700); assert.equal(s.flow.st, 'ask'); assert.equal(s.shown, 15); assert.deepEqual(s.of('ui', 'ask').pop().a, [2, true, 2]); s.flow.nudge(); s.until('done'); assert.equal(s.shown, 16); assert.deepEqual(n, [0, 1]); assert.deepEqual(acts(s), ['roll', 'nudge', 'nudge']); assert.equal(s.flow.result.ok, true); assert.deepEqual(s.of('win', 'play').map(p => p.a[0].ok), [false, true]); assert.ok(s.t - s.flow.landed <= 4000); assert.equal(s.of('done').length, 1); assert.equal(s.server.raw.stat.luck, 1); }
});
test('连点十次只算一次；飞着、等着的时候再掷、认了都先不理；回话来两份只加一次', () => {
  const s = thrown(MORE['差一点'], { net: (i, k) => ({ ms: k === 'nudge' ? [600, 650, 700] : 100 }) }), n = seqs(s); s.until('ask'); for (let i = 0; i < 10; i++) s.flow.nudge(); assert.equal(s.flow.again(), false); assert.equal(s.flow.accept(), false); s.step(1200); assert.deepEqual(n, [0]); assert.equal(s.shown, 15); assert.equal(s.server.raw.stat.luck, 2); assert.equal(s.of('ui', 'spark').length, 1); assert.equal(faces(s).filter(v => v === 15).length, 1);
});
test('补点断网、没到、回执丢了：再点还是同一个号，服务器只扣一次；迟到的旧回执不倒退', () => {
  const s = thrown(MORE['差一点'], { net: (i, k) => (k === 'nudge' && i === 1 ? { down: 1 } : { ms: 80 }) }), n = seqs(s); s.until('ask'); s.flow.nudge(); s.step(500); assert.equal(s.shown, 14); s.flow.nudge(); s.step(700); assert.deepEqual(n, [0]); assert.equal(s.shown, 15);
  const e = thrown(MORE['差一点'], { net: (i, k) => (k === 'nudge' && i === 1 ? { eaten: 1 } : k === 'refresh' ? { lost: 1 } : { ms: 80 }) }), m = seqs(e); e.until('ask'); e.flow.nudge(); e.step(7000); assert.equal(e.flow.nudge(), false, '还在等'); e.step(1500); assert.equal(e.flow.nudge(), true); e.step(900); assert.deepEqual(m, [0, 0]); assert.equal(e.server.raw.stat.luck, 2, '只扣了一次'); assert.equal(e.shown, 15);
  const g = thrown(MORE['差一点']); g.until('ask'); const old = g.server.state(); g.flow.nudge(); g.step(700); g.flow.receive(old); g.step(500); assert.equal(g.shown, 15); assert.equal(g.flow.cur.nudges, 1);
});
test('重掷的回应没到不发补点；重掷完从 0 数；没有体力也能补；canNudge 是假就点不动', () => {
  const s = thrown(Object.assign({}, MORE['差一点'], { dice: [10, 11] }), { net: (i, k) => ({ ms: k === 'reroll' ? 3000 : 80 }) }), n = seqs(s); s.until('ask'); s.flow.nudge(); s.step(700); s.flow.again(); assert.equal(s.flow.nudge(), false); s.until('wait'); assert.equal(s.flow.nudge(), false); s.flow.cast(); s.step(1500); assert.equal(s.flow.st, 'net'); assert.equal(s.flow.nudge(), false); s.until('ask'); assert.equal(s.flow.cur.nudges, 0); s.flow.nudge(); s.until('done'); assert.deepEqual(n, [0, 0]); assert.equal(s.shown, 16);
  const z = thrown(MORE['差一点没体力']); z.until('ask'); assert.deepEqual(z.of('ui', 'ask').pop().a, [-1, true, 3]); z.flow.nudge(); z.step(600); z.flow.nudge(); z.until('done'); assert.equal(z.flow.result.ok, true);
  const f = thrown(Object.assign({}, MORE['差一点'], { dice: [5] })); f.until('ask'); assert.equal(f.of('ui', 'ask').pop().a[2], 0); assert.equal(f.flow.nudge(), false); assert.deepEqual(acts(f), ['roll']);
});
test('补到一半退出再进来：合计、剩几点都在，接着补是下一个号；别的手机补过也跟上；中途拆掉不再出声', () => {
  const v = createServer(MORE['差一点']); v.act('roll', { at: 'mid' }); v.act('nudge', { at: 'mid', seq: 0 }); const s = sim({ kind: 'mid', server: v }); s.server = v; const n = seqs(s); s.flow.open(v.state()); assert.equal(s.flow.st, 'ask'); assert.deepEqual(s.of('die', 'place')[0].a, [10, 15]); assert.ok(!s.of('ui', 'row')[0].a[0].some(b => b.k === 'luck')); s.flow.nudge(); s.until('done'); assert.deepEqual(n, [1]); assert.equal(s.shown, 16);
  const p = thrown(MORE['差一点']); p.until('ask'); p.flow.receive(p.server.act('nudge', { at: 'mid', seq: 0 })); p.step(400); assert.equal(p.shown, 15); p.flow.receive(p.server.act('nudge', { at: 'mid', seq: 1 })); p.until('done'); assert.equal(p.flow.result.ok, true);
  const q = thrown(MORE['差一点']); q.until('ask'); q.flow.nudge(); q.flow.free(); const k = q.out.length; q.flow.receive(q.server.state()); q.flow.fail('NET'); q.flow.tick(); assert.equal(q.out.length, k); assert.equal(q.flow.jobs, 0);
});
test('三个钮：320 宽也不叠，每个至少 44×44，字放大 1.3 倍还装得下；只有「再掷」是亮的', () => {
  const css = fs.readFileSync(path.join(__dirname, '../index.wxss'), 'utf8'), get = (s, k) => { const m = new RegExp('(?:^|\\n)' + s.replace(/\./g, '\\.') + ' \\{[^}]*?\\b' + k + ': ([^;]+);').exec(css); return m && m[1]; }, W = 320 - 48, quit = parseInt(get('.dz__quit.slim', 'width')), add = [parseInt(get('.dz__quit.add', 'right')), parseInt(get('.dz__quit.add', 'width'))], star = parseInt(get('.three', 'right'));
  assert.ok(quit >= 44 && add[1] >= 44 && add[0] - quit >= 8 && star - add[0] - add[1] >= 8 && W - star >= 44); const z = 1.3; assert.ok(17 * z * 3 + 38 + 17 * z * .6 <= W - star + 8, '去摇球'); assert.ok(17 * z * 2 + 38 + 17 * z * 1.2 <= W - star, '再掷 10'); assert.ok(17 * z * 1.8 + 26 <= add[1], '+1'); assert.ok(16 * z * 2 <= quit, '认了'); assert.equal(get('.three', 'background'), 'var(--how)'); assert.equal(get('.dz__quit', 'background'), 'var(--popc)');
});
test('假服务器和幸运那份合同一样：差得比手里多不给补，号对不上不再扣，够了就定', () => {
  const v = createServer(MORE['差一点']); let r = v.act('roll', { at: 'mid' }); assert.deepEqual([r.mid.canNudge, r.mid.nudges, r.mid.need - r.mid.total], [true, 0, 2]); r = v.act('nudge', { at: 'mid', seq: 0 }); assert.equal(r.mid.total, 15); r = v.act('nudge', { at: 'mid', seq: 0 }); assert.deepEqual([r.mid.total, r.stat.luck], [15, 2]); r = v.act('nudge', { at: 'mid', seq: 1 }); assert.deepEqual([r.mid.ok, r.mid.final, r.mid.canNudge, r.stat.luck], [true, true, false, 1]); assert.equal(v.act('nudge', { at: 'mid', seq: 2 }).errorCode, 'DR_SETTLED');
});
