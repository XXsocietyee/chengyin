/* 从骰子停住到出输赢：一条一条加，每一跳的数字、音高级数、总时长；点一下跳到底；手机忙；它那颗上没有比 20 大的数。 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { createServer, CASES, MORE } = require('../demo.js'), { sim } = require('./sim.js'), { rig } = require('./rig.js'), { rivalOf } = require('../engine/fields.js'), { seed } = require('../../run-die/test/help.js');
seed(5);
const thrown = (c, o) => { const server = createServer(c), s = sim(Object.assign({ kind: c.kind, server }, o)); s.server = server; s.flow.open(server.state()); s.until('wait'); s.flow.cast([0, -1]); return s; };
const deal = (c, o) => { const v = createServer(c), x = rig(Object.assign({ kind: c.kind, run: v.state(), net: (t, p) => ({ ms: 200, run: v.act(t, p) }) }, o)); x.v = v; return x; };
const NEAR = Object.assign({}, MORE['差一点'], { stat: { hp: 2, sta: 2, luck: 0 } }), MOST = { kind: 'mid', d20: true, dice: [2], clue: true, deeds: [1], stat: { hp: 1, sta: 1, luck: 0 }, need: { mid: 40 }, extra: Array.from({ length: 16 }, (_, i) => ({ k: 'mod', n: 1, label: '第' + i + '样' })) };
/* 名字：[怎么摆, 每一跳的数字, 音高级数] */
const T = { 一条: [MORE['一条'], [17], [1]], 三条: [MORE['三条'], [13, 15, 17], [1, 2, 3]], 七条带扣分: [MORE['七条'], [11, 13, 15, 17, 20], [-1, 0, 1, 2, 3]], 扣分: [MORE['扣'], [12, 14, 16, 17], [-1, 0, 1, 2]], 差一点: [NEAR, [12, 14], [1, 2]] };
test('每一跳照顺序累加，音高一条比一条高、扣的往下一级；从停住到出输赢不超过 1.5 秒；减弱动态同一张时间表', () => {
  for (const reduced of [false, true]) for (const k of Object.keys(T)) {
    const [c, nums, lv] = T[k], s = thrown(c, { reduced }); s.until('show'); const t0 = s.flow.landed, face = s.of('die', 'face').filter(q => q.t >= t0 && q.a[0] != null), f = s.out.filter(q => q.who === 'feel' && /tick|leap/.test(q.what) && q.t >= t0), all = s.of('win', 'play')[0].t - t0, tag = k + reduced;
    assert.deepEqual(face.map(q => +q.a[0]), nums, tag); assert.deepEqual(f.map(q => q.a[0]), lv, tag); assert.equal(nums[nums.length - 1], s.server.raw[c.kind].total); assert.ok(all <= 1500, `${tag} ${all}`);
    assert.ok(face[0].t - t0 >= 250, tag + ' 先看清骰面'); if (lv[0] < 0) assert.ok(s.of('ui', 'fly')[1].t >= face[0].t, '扣的先掉，加的才起飞'); face.slice(1).forEach((q, i) => assert.ok(q.t - face[i].t >= 90, `${tag} 太挤 ${q.t - face[i].t}`)); assert.equal(f.filter(q => q.what === 'leap').length, s.flow.cur.ok ? 1 : 0, tag); f.forEach((q, i) => assert.equal(q.t, face[i].t, '撞上、跳数、震是同一刻'));
    if (!reduced) console.log(`${k}：${all} 毫秒，每一跳在 ${face.map(q => q.t - t0).join(' ')}`);
  }
});
test('扣的那条往红走，加回来就褪掉；过门槛那条当场变成过的颜色', () => { const s = thrown(MORE['扣']); s.until('show'); assert.deepEqual(s.of('die', 'glow').map(q => q.a[0]), [false, null, true]); });
test('没有加成：不演，不空等；掷出 20、掷出 1、幸运面照旧，不加加成', () => {
  for (const [c, most] of [[CASES['first-win'], 180], [Object.assign({}, MORE['一条'], { stat: { hp: 0, sta: 4, luck: 0 } }), 180], [CASES['mid-20'], 344], [CASES['mid-lucky'], 1100], [MORE['掷出1'], 900]]) { const s = thrown(c); s.until('show'); const all = s.of('win', 'play')[0].t - s.flow.landed; assert.ok(all <= most, c.kind + all); assert.equal(s.of('ui', 'fly').length, 0); assert.equal(s.of('ui', 'sum').length, 0); assert.equal(s.of('feel', 'tick').length, 0); }
});
test('十八条也只露四条、其余并成一条：一条一条加，1.5 秒内，最后对上', () => { const s = thrown(MOST); s.until('show'); const all = s.of('win', 'play')[0].t - s.flow.landed, h = s.of('ui', 'hit'); assert.equal(h.length, 5); assert.ok(all <= 1500, all); assert.deepEqual(h.map(q => q.a[0]), h.map((q, i) => i)); assert.equal(s.shown, s.server.raw.mid.total); });
test('点一下跳到底：剩下的一次加完、只震一下、数字对，马上出输赢；连点不跳过输赢那一屏，也不多发一次请求', () => {
  for (const k of Object.keys(T)) for (const wait of [0, 300, 500, 700]) {
    const c = T[k][0], s = thrown(c); s.until('sum'); s.step(wait); if (s.flow.st !== 'sum' || s.shown === s.server.raw[c.kind].total) continue; const n = s.out.filter(q => /^(tick|leap)$/.test(q.what)).length, t = s.t; for (let i = 0; i < 12; i++) { s.flow.tap(); s.step(20); }
    const f = s.out.filter(q => /^(tick|leap)$/.test(q.what)).slice(n); assert.equal(f.length, 1, k + wait); assert.equal(f[0].what, s.flow.cur.ok ? 'leap' : 'tick'); assert.equal(s.shown, s.server.raw[c.kind].total); const w = s.of('win', 'play')[0]; assert.ok(w.t - t <= 100, k + (w.t - t)); assert.equal(s.of('win', 'skip').length, 0, '连点把输赢也跳了'); assert.equal(f[0].a[0], T[k][2].slice(-1)[0], '音高到顶那一级');
    s.until(['ask', 'done']); const g = s.of('ui', 'big'); assert.ok(g.find(q => !q.a[0]).t - g[0].t >= 900, '大字停够'); assert.equal(s.sent.length, 1);
  }
});
test('手机忙，一格 50 毫秒：照样 1.5 秒内，顺序不乱，每一条都露过面', async () => {
  for (const k of ['三条', '七条带扣分', '差一点']) for (const reduced of [false, true]) {
    const [c, nums] = T[k], x = deal(c, { frame: 50, reduced }); await x.until('wait'); x.s.flow.cast([0, -1.2]); await x.until('sum'); const t0 = x.s.flow.landed, was = [], f = x.s.die.face; x.s.die.face = (a, q) => { if (a != null) was.push(+a); return f(a, q); }; const seen = new Set();
    while (x.s.flow.st === 'sum') { await x.go(50); x.s.ui.list.rows.filter(q => q.on).forEach(q => seen.add(q.t)); } const all = x.clock.now() - t0; assert.ok(all <= 1500, `${k} ${all}`); assert.deepEqual(was, nums); assert.equal(seen.size, nums.length); x.free();
  }
});
test('地方：320、390 宽，字 1 倍、1.3 倍，正在加的那几条在你那颗旁边、它那颗下面，不压骰子、气泡、胶囊，不出屏；放不下只留三条往上滚', async () => {
  const M = require('../../../core/measure.js'), long = Object.assign({}, MORE['七条'], { extra: MORE['七条'].extra.concat({ k: 'mod', n: 1, label: '柜台后面那盏还没关的灯' }) }); let rolled = 0;
  for (const big of [1, 1.3]) for (const [W, H] of [[320, 568], [390, 844]]) for (const c of [MORE['七条'], long, MORE['三条']]) {
    M.setBig(big); const x = deal(c, { W, H, top: 24, cap: { left: W - 97, bottom: 60 } }); await x.until('wait'); await x.go(700); const check = () => { const l = x.s.ui.list, on = l.rows.filter(q => q.on), r = x.s.rival.at(), d = x.s.die.at(), u = x.s.ui.bub, tag = `${W} ${big} ${x.s.flow.st}`; assert.ok(l.fs >= 12); on.forEach(q => { assert.ok(q.left > W * 0.58 && q.top >= 60, tag + ' 出屏或压宠物 ' + q.left); assert.ok(q.top >= r.y + r.r, tag + ' 高过它那颗的底'); assert.ok(Math.hypot(Math.max(0, q.left - d.x), Math.max(0, q.top - d.y, d.y - q.bottom)) >= d.r - 1, tag + ' 压你那颗'); if (u.on) assert.ok(u.y + u.h <= q.top + 1 || u.x + u.w / 2 <= q.left + 1, tag + ' 压气泡'); }); on.slice(1).forEach((q, i) => assert.ok(q.top >= on[i].bottom, tag + ' 叠住')); if (!l.all) { rolled++; assert.ok(on.length <= 3); } return on; };
    check(); x.s.flow.cast([0, -1.2]); await x.until('sum'); while (x.s.flow.st === 'sum') { await x.go(16); check(); } assert.equal(check().pop().n, '+' + x.s.flow.row.slice(-1)[0].n); await x.go(32); assert.equal(x.view.whyOn, false, '全加完就退下去，不留到输赢'); x.free();
  } M.setBig(1); assert.ok(rolled > 0);
});
test('它那颗：大于 20 写 18，旁边挂差的，合起来还是门槛；不超过 20 照旧；立体的、画好的、平面的都一样；「几比几」不变', async () => {
  for (let n = 1; n <= 30; n++) { const q = rivalOf(n); assert.ok(q.n <= 20); assert.equal(q.n + (+q.more || 0), n); assert.equal(!!q.more, n > 20); }
  for (const o of [{}, { reduced: true }, { gl: false }]) for (const [k, n, more] of [['end-win', 18, '+4'], ['mid-win', 16, '']]) {
    const x = deal(CASES[k], o); await x.until('wait'); const near = () => { const [, a, b] = /translate\(([-\d.]+)px,([-\d.]+)px/.exec(x.view.moreAt), r = x.s.rival.at(); assert.ok(+a > r.x && +a + 34 < 390 && Math.abs(+b - r.y) < r.r * 1.4, '贴着它那颗'); const z = +/font-size:(\d+)px/.exec(x.view.moreAt)[1], v = +a + 2 * z * 0.62; assert.ok(Math.hypot(Math.max(0, +a - r.x), Math.max(0, r.y - (+b + z + 4))) > r.r * 0.84 && v < 390, '压着骰子上的字'); }; assert.equal(x.s.rival.n, n); assert.equal(x.view.more || '', more); if (more) near(); x.s.flow.cast([0, -1]); await x.until('show'); await x.go(64); if (more) { near(); assert.equal(x.view.big.s, `${x.v.raw.end.total} 比 22`); } assert.equal(x.view.more || '', more); await x.until('done'); x.free();
  }
  const { deal: film } = require('./drawn.js'), x = film(CASES['end-win'], { by: 'film', look: 'paper', pal: 'default' }); await x.until('wait'); assert.equal(x.s.scene.film, true); assert.equal(x.s.rival.n, 18); assert.equal(x.view.more, '+4'); x.free();
  const v = createServer(CASES['end-lose']); v.act('roll', { at: 'end' }); const y = rig({ kind: 'end', run: v.state(), net: (t, p) => ({ ms: 200, run: v.act(t, p) }) }); await y.until('ask'); await y.go(64); assert.equal(y.s.rival.n, 18); assert.equal(y.view.more, '+4', '重进'); y.s.flow.again(); await y.until('wait'); await y.go(200); assert.equal(y.view.more, '+4', '再掷'); y.free();
});
test('飞过去的图形从自己那一条出来，走在它那颗左边：四套走法都不压到「18」「+4」', async () => {
  const at = (v, i) => { const m = /translate\(([-\d.]+)px,([-\d.]+)px/.exec(v.fly[i]); return m && !v.used[i] ? [v.bits[i].x + +m[1], v.bits[i].y + +m[2]] : null; };
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const [W, H] of [[320, 568], [390, 844]]) {
    const x = deal(MORE['七条'], { W, H, look }); await x.until('wait'); x.s.flow.cast([0, -1]); await x.until('sum'); let seen = 0;
    while (x.s.flow.st === 'sum') { await x.go(16); const f = x.s.rival.at(); (x.view.fly || []).forEach((_, i) => { const p = at(x.view, i); if (!p) return; seen++; assert.ok(Math.hypot(p[0] - f.x, p[1] - f.y) >= f.r + 10 && (p[0] + 12 <= f.x + f.r * .8 || p[1] + 12 <= f.y - f.r), `${look} ${W} 第 ${i} 条 ${p} 压到 ${f.x} ${f.y} ${f.r}`); }); }
    assert.ok(seen > 20, look + seen); x.free && x.free();
  }
});
