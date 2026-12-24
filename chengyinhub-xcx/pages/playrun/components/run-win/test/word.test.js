/* 输赢大字和输了那句：真的状态机、真的骰子、真的输赢那一段，一格一格量。 */
'use strict';
const test = require('node:test'), A = require('node:assert/strict'), { rig } = require('../../run-duel/test/rig.js'), { createServer, CASES } = require('../../run-duel/demo.js'), { BIG, BEAT } = require('../../run-duel/engine/beat.js');
const { words, WORDS } = require('../../../core/pet-words.js'), { inkOf } = require('../engine/word.js'), { contrast, lum } = require('../../../skins/index.js'), { lightOf } = require('../engine/skin.js');
const SLOT = { first: 'start', mid: 'mid', end: 'end' }, SIZES = [[320, 568, 0], [390, 844, 34], [390, 867, 34]];
const deal = (c, o) => { const v = createServer(c), run = v.state(); if (c.bare) run.clue = null; return Object.assign(rig(Object.assign({ kind: c.kind, run, net: (t, p) => { const r = v.act(t, p); if (c.bare) r.clue = null; return { ms: 100, run: r }; } }, o)), { v }); };
const box = (x, y, w, h) => [x, y, x + w, y + h], hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], px = (s, k) => +new RegExp(k + ':([\\d.]+)px').exec(s)[1];
/* 这一刻画面上各样东西占哪儿。骰子、宠物跟着镜头放大 */
function scene(x) {
  const g = x.s.geo(), l = /origin:([-\d.]+)px ([-\d.]+)px;transform:translateY\(([-\d.]+)px\) scale\(([\d.]+)/.exec(x.view.lens || ''), [ox, oy, up, z] = l ? l.slice(1).map(Number) : [0, 0, 0, 1], at = (a, b, w, h) => box((a - ox) * z + ox, (b - oy) * z + oy + up, w * z, h * z), o = {};
  for (const k of ['die', 'rival']) o[k] = at(g[k].x - g[k].r, g[k].y - g[k].r, g[k].r * 2, g[k].r * 2);
  o.pet = at(g.pet.x - g.pet.w / 2, g.pet.t, g.pet.w, g.pet.h);
  const b = x.s.ui.bub; if (b.on && b.w) o.bub = box(b.x - b.w / 2, b.y, b.w, b.h); if (x.view.ask) o.ask = box(0, x.H - x.safe - 122, x.W, 88);
  const q = x.view.big; if (q) { const f = px(q.a, 'font-size'), w = Math.max([...q.w].length * f, [...q.s].length * px(q.b, 'font-size')); o.big = box((x.W - w) / 2, px(q.css, 'top'), w, px(q.css, 'height')); o.f = f; }
  return o;
}
/* 从停稳演到能动，记下时刻表。hurry：每一格都点一下 */
async function watch(x, hurry) {
  const T = { on: 0, off: 0, says: [], over: 0 }, L = x.s.flow.landed; let gone = 0, was = null;
  for (let i = 0; i < 400; i++) {
    const t = x.clock.now() - L, q = x.view.big, st = x.s.flow.st, b = x.s.ui.bub;
    if (st === 'show' && !T.sum) T.sum = t; if (q && !/off/.test(q.cls) && !T.on) { T.on = t; T.word = q; } if (q && /off/.test(q.cls) && !T.off) { T.off = t; gone = t + BIG.out; }
    if (b.on && b.text !== was) T.says.push([t, b.text]); was = b.on ? b.text : null;
    if (q && t < (gone || 1e9)) { const o = scene(x); for (const k of ['die', 'rival', 'pet', 'bub', 'ask']) if (o[k] && (k !== 'ask' || t < (gone || 1e9) - 20)) A.ok(!hit(o.big, o[k]), `${x.tag} ${t} 毫秒 大字压着 ${k} ${o.big.map(Math.round)} / ${o[k].map(Math.round)}`); A.ok(o.big[0] >= 8 && o.big[3] <= x.H - x.safe, x.tag + ' 出边了'); A.ok(o.f >= 32, `${x.tag} 字太小 ${o.f}`); T.f = o.f; }
    if (/^(ask|done)$/.test(st)) { T.over = t; T.st = st; break; } if (hurry && st === 'show') x.s.hand.down({ x: 5, y: 5 }); await x.go(16);
  }
  T.gone = gone; return T;
}
/* 还不认新规矩的后端（old）：输了就定，宠物马上接一句。新后端：输了还能花体力再掷，大字退干净才问「认输？」，不先说「归我了」 */
const OLD = c => Object.assign({ old: true }, c), LOST = Object.assign({}, CASES['end-lose'], { stat: { hp: 4, sta: 5, luck: 0 } }), TWICE = Object.assign({}, CASES['mid-again'], { dice: [6, 5] });
const TELL = [
  ['开局赢有线索', CASES['first-win'], 'win'], ['开局赢没线索', Object.assign({ bare: 1 }, CASES['first-win']), 'win'], ['开局输', CASES['first-lose'], 'lose', 'startLost'],
  ['路上赢', CASES['mid-win'], 'win'], ['路上输', OLD(CASES['mid-noluck']), 'lose', 'midLost'], ['结尾赢', CASES['end-win'], 'win'], ['结尾输', OLD(LOST), 'lose'],
  ['再掷后赢', CASES['mid-again'], 'win', '', 1], ['再掷后输', OLD(TWICE), 'lose', 'midLost', 1],
  ['路上输，还能再掷', CASES['mid-noluck'], 'lose', '', 0, 1], ['结尾输，还能再掷', LOST, 'lose', '', 0, 1], ['再掷后又输，还能再掷', TWICE, 'lose', '', 1, 1]
];
for (const reduced of [false, true]) for (const [name, c, cls, key, twice, asks] of TELL) test(`${name}${reduced ? '（减弱动态）' : ''}：大字、那一句、能动，三个尺寸都不压东西`, async () => {
  for (const [W, H, safe] of SIZES) {
    const x = deal(c, { W, H, safe, reduced }); x.safe = safe; x.tag = `${name} ${W}×${H}`; const throwIt = async () => { await x.until('wait'); await x.go(700); x.s.flow.cast([0.1, -1]); await x.until('show'); };
    await throwIt();
    if (twice) { const a = await watch(x); A.equal(a.st, 'ask'); A.match(a.word.cls, /lose/); A.ok(a.over >= a.gone - 20); x.s.flow.again(); await throwIt(); }
    const T = await watch(x), d = x.v.raw[SLOT[c.kind]], sr = `${d.ok ? '你赢了' : '你输了'}，${d.total} 比 ${d.need}`;
    A.equal(T.word.cls, cls); A.equal(T.word.w, d.ok ? '你赢了！' : '你输了'); A.equal(T.word.s, `${d.total} 比 ${d.need}`); A.equal(T.word.say, sr);
    A.ok(T.on - T.sum <= 32, `${x.tag} 出来晚了 ${T.on - T.sum}`); A.ok(T.off - T.on >= 1200 + BIG.in - 20, `${x.tag} 只停了 ${T.off - T.on}`); A.ok(T.over >= T.gone - 20, `${x.tag} 没退完就往下走 ${T.over} ${T.gone}`); A.ok(T.over <= 4000, `${x.tag} ${T.over}`);
    if (key) { A.equal(T.says[0][1], words(key, 'peng')); A.ok(T.says[0][0] - T.on <= BIG.talk + 32); A.ok(T.over - T.says[0][0] >= 1200, `${x.tag} 那句只留了 ${T.over - T.says[0][0]}`); } else A.deepEqual(T.says, asks ? [[T.over, '认输？']] : []); A.equal(T.st, asks ? 'ask' : 'done', x.tag);
    if (W === 390 && H === 844) console.log(`${name}${reduced ? '·减弱' : ''} 大字 ${T.on}～${T.off} 字号 ${T.f}${key ? ' 说话 ' + T.says[0][0] : ''} 能动 ${T.over}`); x.free();
  }
});
test('一直点快进：大字照样看得清，输了那句照样读得完，不晚于 4000', async () => {
  for (const [name, c, , key] of TELL.filter(q => !q[4])) for (const reduced of [false, true]) { const x = deal(c, { reduced, safe: 34 }); x.safe = 34; x.tag = name; await x.until('wait'); x.s.flow.cast([0.1, -1]); await x.until('show'); const T = await watch(x, true); A.ok(T.off - T.on >= (key ? 1200 : 600), `${name} ${T.off - T.on}`); A.ok(T.over >= T.gone - 20 && T.over <= 4000); if (key) A.ok(T.over - T.says[0][0] >= 1200); x.free(); }
});
test('二十、幸运、险胜、差一点、骰子停在不同地方：三个尺寸都不压东西，也不小于 32', async () => {
  for (const k of ['first-20', 'first-edge', 'mid-20', 'mid-lucky', 'mid-near', 'mid-leap', 'end-20', 'end-leap', 'end-lucky']) for (const [W, H, safe] of SIZES) for (const v of [[0.6, -0.4], [-0.7, -2.4]]) { const x = deal(CASES[k], { W, H, safe }); x.safe = safe; x.tag = `${k} ${W}×${H} ${v}`; await x.until('wait'); await x.go(700); x.s.flow.cast(v); await x.until('show'); const T = await watch(x); A.ok(T.over <= 4000, `${x.tag} ${T.over}`); x.free(); }
});
test('比分那行：掷出 20 只写「掷出 20」，幸运赢不写，其余写总数比门槛；读屏念的一样；真演一遍也是', async () => {
  const { textOf } = require('../engine/word.js'); A.deepEqual(textOf({ ok: true, crit: true, n: 20, total: 20, need: 22 }), { w: '你赢了！', s: '掷出 20', say: '你赢了，掷出 20' }); A.equal(textOf({ ok: true, lucky: true, n: 5, total: 5, need: 22 }).s, '掷出 5，幸运救场'); A.equal(textOf({ ok: false, n: 1, total: 6, need: 22 }).s, '6 比 22');
  for (const [k, s] of [['end-20', '掷出 20'], ['mid-20', '掷出 20'], ['first-20', '掷出 20'], ['end-lucky', '掷出 1，幸运救场']]) { const x = deal(CASES[k]); x.safe = 0; x.tag = k; await x.until('wait'); x.s.flow.cast([0.1, -1]); await x.until('show'); A.equal((await watch(x)).word.s, s); x.free(); }
});
test('输了：说完装没事，憋笑发抖，憋不住欢呼；还能再掷就只装没事，也先不说「归我了」', async () => {
  const x = deal(CASES['first-lose']), acts = []; const T = require('../engine/timeline.js'), { BIG: B } = require('../../run-duel/engine/beat.js'); A.equal(T.TALK, B.talk);
  /* 先张着手把话说出来，再装没事、憋着抖、憋不住笑；手停在两边，不举过头顶挡住那句话 */
  for (const kind of ['first', 'mid']) for (const total of [3, 8, 14, 15]) { const p = T.plan({ kind, ok: false, n: 3, total, need: 16, dPet: 10 }), c = p.cues.filter(q => (q.who === 'pet' && /^(act|pose)$/.test(q.what) || q.who === 'shiver') && q.t >= B.talk).map(q => [q.t, q.who === 'shiver' ? 'shiver' + (q.what > 0 ? 1 : 0) : q.a[0]]); A.deepEqual(c.map(q => q[1]), ['talk', 'idle', 'sniff', 'shiver1', 'shiver0', 'cheer', 'cheer'], kind + total); A.ok(c[1][0] - c[0][0] >= 400, '话没说完'); A.ok(c[4][0] - c[3][0] >= 180, `抖太短 ${c[4][0] - c[3][0]}`); A.ok(c[5][0] < p.tEnd - 200, '还没笑就完了'); A.deepEqual(p.last.slice(0, 3), ['pose', 'cheer', 5]); }
  for (const kind of ['mid', 'end']) { const p = T.plan({ kind, ok: false, n: 5, total: 8, need: 16, dPet: 10, again: true }); A.ok(!p.cues.some(q => q.who === 'shiver' || q.a && q.a[0] === 'cheer'), '还能再掷就不演完'); A.equal(p.last[1], 'idle'); }
  x.free(); const y = deal(CASES['mid-again']); y.safe = 0; y.tag = '还能再掷'; await y.until('wait'); y.s.flow.cast([0.1, -1]); await y.until('show'); const w = await watch(y); A.equal(w.st, 'ask'); A.ok(!w.says.some(q => q[1] === words('midLost', 'peng'))); y.free();
});
test('开口那句：没说会送东西就只说门槛，说了才许诺；作者写过的不动', async () => {
  const say = async (c, o) => { const x = deal(c, o); await x.until('wait'); await x.go(32); const t = x.s.ui.bub.text; x.free(); return t; }, F = { kind: 'first' }, M = { kind: 'mid' };
  A.equal(await say(F), '掷到 11 就算你赢！'); A.equal(await say(M), '那边好像有东西，要不要看看？'); A.equal(await say(Object.assign({ say: '来，掷。' }, F), {}), '来，掷。'); A.equal(await say(Object.assign({ say: '来，掷。' }, M)), '来，掷。');
  const { createFlow } = require('../../run-duel/engine/flow.js'); for (const who of Object.keys(WORDS.midLost)) for (const [c, key] of [[{ kind: 'first', need: { start: 9 } }, 'startPrize'], [M, 'midAgain'], [{ kind: 'mid', clue: false }, 'midFirst']]) { const v = createServer(c), out = []; let t = 0; const f = createFlow({ kind: c.kind, now: () => t, who, prize: true, emit: (w, k, a) => { if (k === 'say' && a) out.push(a); } }), r = v.state(); if (c.need) r.say.start = '掷到 9，我给你看样东西。'; f.open(r); for (; t < 1500; t += 16) f.tick(); A.equal(out[0], words(key, who, { n: 9 })); }
});
test('颜色：四套外观、五种配色，字和它背后都分得开；输了不用红字，星尘赢和输不是同一种', () => {
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) { const s = lightOf(l, p), a = inkOf(l, p, { ok: true }), b = inkOf(l, p, { ok: false }), dark = lum(a.c) < lum(s.sky), bg = dark ? [s.g1, s.sky] : [s.sky]; for (const k of [a, b]) for (const g of bg) A.ok(contrast(k.c, g) >= (dark ? 3 : 4.5), `${l}/${p} ${k.c} ${g}`); if (l === 'stardust' && !dark) A.notEqual(a.c, b.c); for (const k of [a, b]) { const [r, g, bl] = [1, 3, 5].map(i => parseInt(k.c.slice(i, i + 2), 16)); A.ok(r - Math.max(g, bl) < 60, '不许是红字 ' + k.c); } }
});
test('按了返回、中途拆掉：不留定时器，大字不再冒出来', async () => { const x = deal(CASES['mid-win']); await x.until('wait'); x.s.flow.cast(); await x.until('show'); x.s.back(null); const n = x.sets.filter(q => 'big' in q).length; await x.go(3000); A.equal(x.sets.filter(q => 'big' in q).length, n); A.equal(x.s.flow.jobs, 0); x.free(); });
