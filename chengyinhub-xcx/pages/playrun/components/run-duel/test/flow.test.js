'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { createServer, CASES } = require('../demo.js'), { sim } = require('./sim.js'), F = require('../engine/fields.js'), { SAY } = require('../engine/beat.js');
const SLOT = { first: 'start', mid: 'mid', end: 'end' };
const go = (c, o) => { const server = createServer(c), s = sim(Object.assign({ kind: c.kind, server }, o)); s.server = server; s.flow.open(server.state()); return s; };
const acts = s => s.sent.map(x => x.type);
/* 演到底。answer(s) 决定要不要重掷 */
function play(s, again) { s.until('wait'); s.flow.cast([0, -1]); for (let i = 0; i < 6 && s.flow.st !== 'done'; i++) { s.until(['ask', 'wait', 'done']); if (s.flow.st === 'ask') { if (again && s.flow.more) { s.flow.again(); s.until('wait'); s.flow.cast([0, -1]); } else s.flow.accept(); } else if (s.flow.st === 'wait') s.flow.cast([0, -1]); } return s; }

test('随机 1000 局：最后的数、输赢和回执一致，一局每种请求只发一次', () => {
  let seed = 11; const r = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 1000; i++) {
    const kind = ['first', 'mid', 'end'][i % 3], c = { kind, seed: 100 + i * 7, stat: { hp: r(6), sta: 3, luck: r(6) }, deeds: [1, 2, 3, 4].slice(0, r(5)), clue: !!r(2), sideDone: !!r(2), old: i % 6 > 2 };
    const s = play(go(c, { net: () => ({ ms: r(4000) }), from: r(2) ? { x: 1, y: 1, w: 34 } : null }), !!r(2));
    const d = s.server.raw[SLOT[kind]], tag = `第 ${i} 局 ${JSON.stringify(c)}`;
    assert.equal(s.flow.st, 'done', tag); assert.equal(s.shown, d.total === d.n ? d.n : d.total, tag); assert.equal(s.flow.result.total, d.total, tag); assert.equal(s.flow.result.ok, d.ok, tag); assert.equal(d.final, true, tag);
    const a = acts(s), re = a.filter(k => k === 'reroll').length; assert.equal(new Set(a).size, re > 1 ? a.length - re + 1 : a.length, tag); assert.ok(re <= (c.old ? 1 : 3), tag); const p = s.of('win', 'play').pop().a[0]; assert.deepEqual([p.ok, p.total, p.crit, p.lucky], [d.ok, d.total, d.crit, d.lucky], tag);
    assert.equal(s.flow.jobs, 0, tag);
  }
});
test('回执 0、300、3000、7900、34000 毫秒到：只发一次，不退回手里', () => {
  for (const ms of [0, 300, 3000, 7900, 34000]) { const s = play(go(CASES['mid-win'], { net: () => ({ ms }) })); assert.deepEqual(acts(s), ['roll']); assert.equal(s.of('die', 'abort').length, 0); assert.equal(s.flow.result.total, 26); }
});
test('35 秒没到（服务器其实掷了）：退回手里，重读状态，读到了直接演，不用再扔，不再发', () => {
  const s = go(CASES['mid-win'], { net: (i, k) => (k === 'roll' ? { eaten: 1 } : { ms: 200 }) }); s.until('wait'); s.flow.cast(); s.step(34990); assert.equal(s.flow.st, 'net'); s.step(20); assert.equal(s.of('die', 'abort').length, 1);
  s.until('roll'); assert.equal(s.of('die', 'throw').length, 2); s.until('done'); assert.deepEqual(acts(s), ['roll', 'refresh']); assert.equal(s.flow.result.total, 26);
});
test('断网再连：没有结果才真的再发；重读没成也不卡', () => {
  const s = go(CASES['mid-win'], { net: i => (i < 2 ? { down: 1 } : { ms: 100 }) }); s.until('wait'); s.flow.cast(); s.step(60); s.until('wait'); s.flow.cast(); s.until('done'); assert.deepEqual(acts(s), ['roll', 'refresh', 'roll']); assert.equal(s.server.raw.mid.n, 18);
  const q = go(CASES['mid-win'], { net: i => (i < 5 ? { lost: 1 } : { ms: 100 }), lostAbort: 1 }); for (let i = 0; i < 6 && q.flow.st !== 'done'; i++) { q.until(['wait', 'done']); q.flow.cast(); q.until(['wait', 'done']); } assert.equal(q.flow.st, 'done');
});
test('重读还没回来就又扔了：先等它，有结果就演，不多发', () => {
  const s = go(CASES['mid-win'], { net: (i, k) => (k === 'roll' ? { eaten: 1 } : { ms: 1500 }) }); s.until('wait'); s.flow.cast(); s.step(35000); s.until('wait'); s.flow.cast(); s.until('done'); assert.deepEqual(acts(s), ['roll', 'refresh']);
});
test('同一回执来两次、三次：只演一次', () => {
  const s = play(go(CASES['mid-win'], { net: () => ({ ms: [100, 150, 2500] }) })); assert.equal(s.of('die', 'land').length, 1); assert.equal(s.of('done').length, 1);
});
test('先后两把的回执颠倒：迟到的第一把不演', () => {
  const c = CASES['mid-again'], s = go(c, { net: (i, k) => ({ ms: k === 'roll' ? [100, 9000] : 300 }) }); s.until('wait'); s.flow.cast(); s.until('ask'); s.flow.again(); s.until('wait'); s.flow.cast(); s.until('done'); s.step(9000);
  assert.deepEqual(s.of('die', 'land').map(x => x.a[0]), [6, 14]); assert.equal(s.flow.result.rerolled, true); assert.equal(s.of('done').length, 1);
  const old = s.server.state(); old.stateVersion = 1; old.mid = null; const f = go(CASES['mid-win']); f.until('wait'); f.flow.cast(); f.flow.receive(Object.assign(f.server.state(), { stateVersion: 0 })); assert.equal(f.flow.st, 'net');
  // 等第二把时，第一把的回执又来一次
  const w = go(c, { net: (i, k) => (k === 'reroll' ? { ms: 3000 } : { ms: 100 }) }); w.until('wait'); w.flow.cast(); w.until('ask'); const first = w.server.state(); w.flow.again(); w.until('wait'); w.flow.cast(); w.step(500); w.flow.receive(first); assert.equal(w.flow.st, 'net'); w.until('done'); assert.equal(w.flow.result.n, 14);
});
test('连点十次只发一次：扔、再掷、认了', () => {
  const s = go(CASES['mid-again'], { net: () => ({ ms: 400 }) }); s.until('wait'); for (let i = 0; i < 10; i++) s.flow.cast(); s.until('ask'); for (let i = 0; i < 10; i++) s.flow.again(); assert.equal(s.of('ui', 'burn').length, 1); s.until('wait'); for (let i = 0; i < 10; i++) s.flow.cast(); s.until('done'); assert.deepEqual(acts(s), ['roll', 'reroll']); assert.deepEqual([s.server.raw.stat.sta, s.server.raw.stat.luck], [5, 3], '只扣 1 点体力，幸运不变');
  const a = go(CASES['mid-again']); a.until('wait'); a.flow.cast(); a.until('ask'); for (let i = 0; i < 10; i++) a.flow.accept(); a.until('done'); assert.deepEqual(acts(a), ['roll', 'accept']);
});
test('认了没送到：还停在问的那一步，能再点', () => {
  const s = go(CASES['mid-again'], { net: (i, k) => (k === 'accept' && i === 1 ? { down: 1 } : { ms: 100 }) }); s.until('wait'); s.flow.cast(); s.until('ask'); s.flow.accept(); s.step(80); assert.equal(s.flow.st, 'ask'); s.step(300); s.flow.accept(); s.until('done'); assert.equal(s.server.raw.mid.final, true);
});
test('再掷：花 1 点体力，有几点就能再掷几次；没了换成去摇球，摇回来接着掷；幸运一点不少', () => {
  const s = go({ kind: 'mid', dice: [2, 3, 4, 5], deeds: [], clue: false, stat: { hp: 1, sta: 2, luck: 1 } }), asks = () => s.of('ui', 'ask').filter(x => x.a[0]).map(x => x.a[0]);
  s.until('wait'); s.flow.cast(); s.until('ask'); assert.deepEqual(asks(), [2]); assert.equal(s.flow.again(), true); s.until('wait'); assert.deepEqual(s.of('ui', 'burn')[0].a.slice(0, 1), [1]); s.flow.cast(); s.until('ask'); assert.deepEqual(asks(), [2, 1]); s.flow.again(); s.until('wait'); s.flow.cast(); s.until('ask'); assert.deepEqual(asks(), [2, 1, -1]); assert.deepEqual(s.server.raw.stat, { hp: 1, sta: 0, luck: 1 });
  assert.equal(s.flow.again(true), false, '没体力，拎不起来'); s.step(60000); assert.equal(s.flow.st, 'ask', '不自动认输'); assert.equal(s.flow.again(), true); s.step(500); assert.deepEqual(acts(s), ['roll', 'reroll', 'reroll', 'ball']); assert.equal(s.flow.st, 'ask'); assert.deepEqual(asks(), [2, 1, -1, 1], '补上了，按钮换回来'); assert.equal(s.of('die', 'land').length, 3);
  s.flow.again(); s.until('wait'); s.flow.cast(); s.until('ask'); assert.equal(s.flow.cur.n, 5); s.flow.accept(); s.until('done'); assert.equal(s.flow.result.ok, false); assert.equal(s.flow.result.rerolls, 3); assert.equal(s.server.raw.stat.luck, 1); assert.equal(s.of('die', 'luck').length, 0, '幸运那一面不灭');
});
test('再掷的号跟着第几颗走；没送到、骰子回手里，再扔还是同一个号', () => {
  const c = { kind: 'end', dice: [2, 3, 18], deeds: [], stat: { hp: 1, sta: 3, luck: 0 }, need: { end: 16 } }, seqs = [], s = go(c, { net: (i, k) => (k === 'reroll' && i === 1 ? { eaten: 1, ms: 1 } : { ms: 80 }) }), act = s.server.act; s.server.act = (t, p) => { if (t === 'reroll') seqs.push(p.seq); return act(t, p); };
  s.until('wait'); s.flow.cast(); s.until('ask'); s.flow.again(); s.until('wait'); s.flow.cast(); s.step(1000); s.flow.fail('NET'); s.until('ask'); s.flow.again(); s.until('wait'); s.flow.cast(); s.until('done'); assert.deepEqual(seqs, [0, 1]); assert.equal(s.server.raw.stat.sta, 1); assert.equal(s.flow.result.n, 18); assert.deepEqual(s.of('die', 'land').map(x => x.a[0]), [2, 3, 18]);
});
test('体力在别处花掉了：那颗摆回来，按钮换成去摇球，不把人卡住', () => {
  const s = go({ kind: 'mid', dice: [2, 9], deeds: [], clue: false, stat: { hp: 1, sta: 1, luck: 0 } }); s.until('wait'); s.flow.cast(); s.until('ask'); s.flow.again(); s.until('wait'); s.server.raw.stat.sta = 0; s.server.raw.ver++; const act = s.server.act; s.server.act = (t, p) => act(t === 'refresh' ? '' : t, p); s.flow.cast(); s.until('ask'); s.step(500); assert.equal(s.flow.st, 'ask'); assert.equal(s.of('ui', 'ask').filter(x => x.a[0]).pop().a[0], -1); assert.deepEqual(s.of('die', 'place').pop().a, [2, 3]); s.flow.accept(); s.until('done'); assert.equal(s.of('done').length, 1);
});
test('旧后端重掷：没过、有幸运、没重掷过才问；花光；掷完不再问', () => {
  const OLD = c => Object.assign({}, c, { old: true });
  const s = play(go(Object.assign({}, CASES['mid-again'], { dice: [6, 5], old: true })), true); assert.deepEqual(acts(s), ['roll', 'reroll']); assert.equal(s.of('ui', 'ask').filter(x => x.a[0]).length, 1); assert.equal(s.of('ui', 'burn')[0].a[0], 3); assert.equal(s.flow.result.ok, false);
  for (const k of ['mid-noluck', 'mid-win', 'first-lose', 'mid-lucky']) { const q = play(go(OLD(CASES[k]))); assert.equal(q.of('ui', 'ask').filter(x => x.a[0]).length, 0, k); assert.equal(acts(q).length, 1, k); }
});
test('从落定到能点下一步 ≤ 4000 毫秒（输赢那段按上限 3500 算；它拖到 6000 也不超）', () => {
  const rows = []; for (const win of [3500, 6000]) for (const k of Object.keys(CASES)) { const s = go(CASES[k], { win }); s.until('wait'); s.flow.cast(); s.until(['ask', 'done']); const ms = s.t - s.flow.landed, own = s.of('win', 'play')[0].t - s.flow.landed; assert.ok(ms <= 4000, k + ' ' + ms); if (win === 3500) rows.push(`${k} 较量 ${own} 合计 ${ms}`); }
  console.log(rows.join('\n'));
});
test('越过门槛的那一颗先停一口气', () => {
  const s = play(go(CASES['mid-leap'])), h = s.of('ui', 'hit'), k = s.of('feel', 'leap'); assert.equal(k.length, 1); assert.equal(h.length, 3); const i = h.findIndex(x => x.t === k[0].t), w = s.out.find(x => x.what === 'say' && x.a[0] === SAY.wait); assert.ok(i > 0 && h[i].t - h[i - 1].t >= 390, '前面多停半口气'); assert.ok(w.t < k[0].t && w.t >= h[i - 1].t - 1); assert.ok(s.out.some(x => x.t === k[0].t && x.what === 'glow' && x.a[0] === true), '当场变成过的颜色');
});
test('合计和加成对不上：以 total 为准', () => {
  const s = go(CASES['mid-win']); s.until('wait'); const act = s.server.act; s.server.act = (k, p) => { const r = act(k, p); if (r.mid) r.mid.total = 24; return r; }; s.flow.cast(); s.until('done'); assert.equal(s.shown, 24); assert.equal(s.flow.result.total, 24); assert.deepEqual(acts(s), ['roll']);
});
test('减弱动态：步骤一样多，每一步之间不超过半秒', () => {
  const steps = s => s.out.filter(x => (x.who === 'ui' && /^(fly|hit|row|burn|ask|hush|bye)$/.test(x.what)) || (x.who === 'die' && /^(show|throw|land|face|luck|reset)$/.test(x.what)) || x.who === 'win' || x.who === 'done' || (x.who === 'feel' && !/bounce/.test(x.what))).map(x => x.who + x.what);
  for (const k of Object.keys(CASES)) { const a = play(go(CASES[k], { win: 2000 }), true), b = play(go(CASES[k], { reduced: true }), true); assert.deepEqual(steps(b).sort(), steps(a).sort(), k);
    const w = b.of('win', 'play')[0].t, z = b.out.filter(x => x.t >= b.flow.landed - 0 && x.t <= w && b.of('win', 'play').length === 1).map(x => x.t); for (let i = 1; i < z.length; i++) assert.ok(z[i] - z[i - 1] <= 500, k + ' ' + (z[i] - z[i - 1])); }
});
test('中途拆掉：没有剩下的定时器，也不再出声', () => {
  for (const st of ['in', 'wait', 'net', 'roll', 'sum', 'show', 'ask']) { const s = go(CASES['mid-again']); s.until('wait'); if (st === 'in') { /* 刚进来 */ } else if (st !== 'wait') { s.flow.cast(); s.until(st); } const q = st === 'in' ? go(CASES['mid-again']) : s; q.flow.free(); const n = q.out.length; assert.equal(q.flow.jobs, 0); assert.equal(q.flow.next(), Infinity); q.flow.receive(q.server.act('roll', { at: 'mid' })); q.flow.settled(); q.flow.won(); q.flow.tick(); assert.equal(q.out.length, n, st); }
});
test('点一下快进：什么都不跳过', () => {
  const a = play(go(CASES['mid-leap'])), s = go(CASES['mid-leap']); s.until('wait'); s.flow.cast(); s.until('sum'); assert.equal(s.flow.tap(), true); s.until('show'); assert.ok(s.t - s.flow.landed < 200); s.flow.tap(); s.until('done'); assert.equal(s.of('ui', 'all').length, 1); assert.equal(s.shown, a.shown);
  const n = go(CASES['mid-win'], { net: () => ({ ms: 2000 }) }); n.until('wait'); n.flow.cast(); assert.equal(n.flow.tap(), false);
});
test('示范：轮到你 1 秒内开始，碰过就再也不出；几秒一次由 core/nudge.js 数', () => {
  for (const reduced of [false, true]) { const s = go(CASES['mid-win'], { reduced }); s.until('wait'); const t = s.t; s.step(11000); const h = s.of('nudge'); assert.deepEqual(h.map(x => x.what), ['start']); assert.ok(h[0].t - t <= 1000); s.flow.grab(); s.flow.release(); s.flow.cast(); assert.deepEqual(s.of('nudge').map(x => x.what), ['start', 'done', 'done']); }
  const a = go(CASES['mid-again']); a.until('wait'); a.flow.cast(); a.until('ask'); a.step(700); assert.deepEqual(a.of('nudge').pop().a, ['ask']);
});
test('拎着没松手就被打断：放回手里，不发请求，还能再扔', () => {
  const s = go(CASES['mid-win']); s.until('wait'); s.flow.grab(); assert.equal(s.flow.release(), true); assert.equal(s.flow.st, 'wait'); assert.equal(s.flow.held, false); s.step(9000); assert.deepEqual(acts(s), []); assert.equal(s.of('die', 'throw').length, 0); assert.equal(s.of('ui', 'hand').pop().a[0], true); s.flow.grab(); s.flow.cast([0, -1]); s.until('done'); assert.deepEqual(acts(s), ['roll']);
});
test('hold：真的时候照常进场，但不轮到你；放开才能拎，才出箭头和示范', () => {
  for (const kind of ['first-win', 'mid-win', 'end-win']) for (const from of [null, { x: 1, y: 1, w: 30 }]) {
    const c = CASES[kind], server = createServer(c), s = sim({ kind: c.kind, server, from }); s.server = server; s.flow.hold(true); s.flow.open(server.state()); s.step(5000);
    assert.equal(s.flow.st, 'in'); assert.equal(s.of('die', 'show').length, from ? 1 : 0); assert.equal(s.of('ui', 'hand').length, 0); assert.equal(s.of('nudge').length, 0); assert.equal(s.flow.grab(), false); assert.equal(s.flow.cast(), false);
    s.flow.hold(false); assert.equal(s.flow.st, 'wait'); s.step(1000); assert.equal(s.of('nudge', 'start').length, 1); s.flow.cast(); s.until('done'); assert.deepEqual(acts(s), [c.kind === 'first' ? 'start' : 'roll']);
  }
  const v = createServer(CASES['mid-again']); v.act('roll', { at: 'mid' }); const q = sim({ kind: 'mid', server: v }); q.flow.hold(true); q.flow.open(v.state()); q.step(3000); assert.equal(q.flow.again(), false); assert.equal(q.flow.accept(), false); assert.equal(q.of('nudge').length, 0); q.flow.hold(false); assert.equal(q.of('nudge', 'start').length, 1); q.flow.accept(); q.until('done');
});
test('震动名：结尾出场 stomp，烧掉幸运 burn', () => {
  const s = go(CASES['end-win']); s.until('wait'); s.step(500); assert.deepEqual(s.of('feel').map(x => x.what), ['stomp']);
  const a = play(go(CASES['mid-again']), true); assert.equal(a.of('feel', 'burn').length, 1); assert.equal(a.of('feel', 'shake').length, 0);
});
test('回来接着做：问到一半、掷完没分点、已经定了', () => {
  const v = createServer(CASES['mid-again']); v.act('roll', { at: 'mid' }); const s = sim({ kind: 'mid', server: v }); s.flow.open(v.state()); assert.equal(s.flow.st, 'ask'); assert.deepEqual(s.of('die', 'place')[0].a, [6, 14]); s.flow.accept(); s.until('done');
  const f = createServer(CASES['first-win']); f.act('start'); const q = sim({ kind: 'first', server: f }); q.flow.open(f.state()); assert.equal(q.flow.st, 'done'); assert.equal(q.flow.result.resumed, true); assert.equal(q.sent.length, 0);
});
test('另一台手机先做了：重掷了就演，认了就过', () => {
  const s = go(CASES['mid-again']); s.until('wait'); s.flow.cast(); s.until('ask'); s.flow.receive(s.server.act('reroll', { at: 'mid' })); s.until('done'); assert.equal(s.flow.result.n, 14);
  const a = go(CASES['mid-again']); a.until('wait'); a.flow.cast(); a.until('ask'); a.flow.receive(a.server.act('accept', { at: 'mid' })); assert.equal(a.flow.st, 'done');
});
test('现在掷不了：重读以后交还给页面，不让人白扔；急停：什么都不出现', () => {
  const s = go(CASES['mid-win'], { net: (i, k) => (k === 'roll' ? { down: 1 } : { lost: 1 }) }); s.until('wait'); s.flow.cast(); s.step(60); s.flow.receive(Object.assign(s.server.state(), { canRoll: '', zero: ['hp'] })); s.until('wait'); if (s.flow.st !== 'done') s.flow.receive(Object.assign(s.server.state(), { canRoll: '' })); assert.equal(s.of('done')[0] && s.flow.result.blocked, true);
  const o = go({ kind: 'mid', off: true }); assert.equal(o.flow.result.off, true); assert.equal(o.of('die').length, 0);
});
test('手里的加成照合同摆：没掷时摆的和回执里的一样', () => {
  for (const k of ['mid-win', 'end-win', 'mid-far', 'end-lose']) { const v = createServer(CASES[k]), before = F.preview(v.state(), CASES[k].kind); const r = v.act('roll', { at: CASES[k].kind }); assert.deepEqual(before, F.readDie(r[CASES[k].kind]).bonus, k); }
});
test('四套主题 × 五种配色：按钮上的字、画面上的大字都看得清', () => {
  const { tint, contrast } = require('../engine/tint.js');
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) { const s = tint(l, p); assert.ok(contrast(s.ink, s.popc) >= 4.5, `${l}/${p} 按钮`); assert.ok(contrast(s.ink, s.bg) >= 4.5, `${l}/${p} 大字`); }
});
test('假服务器和合同的参考实现一致：20 个点数 × 路上、结尾', () => {
  const rules = require('../../../../../../contract/dice-run/rules.js');
  for (let n = 1; n <= 20; n++) for (const kind of ['mid', 'end']) for (const luck of [0, 3, 5]) {
    const v = createServer({ kind, dice: [n], stat: { hp: 4, sta: 5, luck }, deeds: [1, 2], sideDone: true }), d = v.act('roll', { at: kind })[kind], plus = d.bonus.reduce((a, b) => a + b.n, 0), j = rules.judge(n, d.need, plus, luck);
    assert.deepEqual({ total: d.total, ok: d.ok, crit: d.crit, lucky: d.lucky }, j); assert.deepEqual(d.bonus, rules.bonus(kind, { hp: 4, deeds: [1, 2], startOk: true, sideDone: true }));
  }
});
test('组件里没有写死的东西：不发请求、不用 eval、engine 不碰 wx、不写死宠物', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), code = ['index.js', 'parts.js'].concat(fs.readdirSync(root + '/engine').map(f => 'engine/' + f));
  for (const f of code) { const t = read(f); assert.ok(!/wx\.request|Math\.random|\beval\(|new Function|three/.test(t), f); assert.ok(!/阿蓬/.test(t.replace(/\/\*[\s\S]*?\*\//g, '')), f); if (/^engine/.test(f)) assert.ok(!/\bwx\./.test(t), f); }
});
test('结尾那句：服务器给的是默认的就用网页那句，作者写过的照作者的', () => {
  const say = c => { const s = go(Object.assign({}, CASES['end-win'], c)); s.until('wait'); return s.of('ui', 'say').map(x => x.a[0]).filter(Boolean)[0]; };
  assert.equal(say({}), SAY.end); assert.equal(say({ say: '灯还亮着，我等你。' }), '灯还亮着，我等你。');
});
test('掷出 20：有加成要收才多等 80 毫秒，开局没有加成就不等，和网页一样', () => {
  const wait = k => { const s = go(CASES[k]); s.until('wait'); s.flow.cast(); s.until(['ask', 'done']); return s.of('win', 'play')[0].t - s.flow.landed; }; const a = wait('first-20'), b = wait('first-win'), c = wait('mid-20'); assert.ok(Math.abs(a - b) <= 10, a + ' ' + b); assert.ok(c - a >= 80, c + ' ' + a);
});

test('最后一掷沿用加成行，幸运变淡，差一分最慢', () => {
  for (const [n, tense] of [[2, .7], [7, 0], [14, 1], [15, 1]]) {
    const s = go({ kind: 'end', dice: [n], deeds: [1, 2], sideDone: true, stat: { hp: 3, sta: 1, luck: 2 } });
    s.until('wait');
    s.flow.cast();
    s.until('show');
    assert.deepEqual(s.of('ui', 'row').at(-1).a[2], [1, 2]);
    assert.equal(s.of('ui', 'dim').length, n === 2 ? 1 : 0);
    assert.equal(s.of('die', 'land')[0].a[1].tense, tense);
    assert.equal(s.sent.length, 1);
    s.stop();
  }
});
