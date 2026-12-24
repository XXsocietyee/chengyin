'use strict';
// 东西最少的时候（两条选项、两张图、三条排序、两对连线、一词两空、两条分类），题的主体占到可用高度的一半以上，中心在屏高 50%～66%，不出屏、不压题面；东西多的照旧。XCX=改以前那一份 跑会红
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path');
const ROOT = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), C = path.join(ROOT, 'pages/playrun/components'), at = (f) => require(path.join(C, f));
const { fakeCanvas } = require(path.join(ROOT, 'tests/playrun/m5-1/fake-canvas.js'));
if (!global.wx) global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }) };
const S = at('q-shell/layout.js'), LOOKS = ['stardust', 'paper', 'survival', 'cyber'], SIZES = [[390, 844], [407, 904], [430, 932]];
const wide = (s, z) => Array.from(String(s)).reduce((a, c) => a + (c > '\u2e7f' ? z : z * 0.55), 0), byFont = (f, t) => wide(t, Number(/([\d.]+)px/.exec(f)[1]));
const opt = (L) => L.map((label, i) => ({ id: `o${i}`, label })), noop = () => {};
const where = (w, h, kind, q) => { const f = S.frame({ w, h, dpr: 2, safe: 34 }, { contentTop: 94, actionTop: 50, actionRight: 100, mid: 66 }), a = S.under(S.area(f, 32.4, kind, true), f, q); return { f, a, stem: f.qTop + 32.4, free: a.bottom - f.qTop - 32.4 }; };
// 每种题 → {top, bottom} 主体从哪到哪；选字的主体是匾和字块两样
const K = {
  竹简(w, h, look, L) { const { createModel } = at('q-choice/engine/model.js'), p = where(w, h, 'choice'), m = createModel({ options: opt(L), judge: true, mat: look, dice: true, W: w, top: p.a.top - 3, bottom: Math.min(h - 36, p.a.bottom + 2), measure: wide, answer: noop, settle: noop, feel: noop, mark: noop }), r = m.g.rows, e = r[r.length - 1]; return { ...p, top: r[0].y0 - 16, bottom: e.y0 + e.H + 16, z: m.g.plan.z }; },
  竹简多选(w, h, look, L) { const { createMulti } = at('q-choice/engine/multi.js'), p = where(w, h, 'choice', { multi: true }), m = createMulti({ options: opt(L), mat: look, dice: true, W: w, top: p.a.top - 3, bottom: p.a.bottom + 2, measure: wide, answer: noop, settle: noop, feel: noop, ready: noop, changed: noop }), r = m.g.rows, e = r[r.length - 1]; return { ...p, top: r[0].y0 - 16, bottom: e.y0 + e.H + 16, z: m.g.plan.z }; },
  两张图(w, h, look, L) { const { layout } = at('q-image/engine/shape.js'), p = where(w, h, 'image'), R = layout(L.map(() => 0.75), 34, p.a.bottom - p.a.top + 26, w, true); return { ...p, top: p.a.top - 26 + Math.min(...R.map((r) => r.y - r.h)), bottom: p.a.top - 26 + Math.max(...R.map((r) => r.y + r.h)) }; },
  排序(w, h, look, L) { const { layout } = at('q-order/layout.js'), p = where(w, h, 'order'), o = layout(L, p.a, look, 'x', byFont, false, true); return { ...p, top: o.top, bottom: o.top + o.H, z: o.fs }; },
  连线(w, h, look, L) { const { layout } = at('q-match/engine/model.js'), p = where(w, h, 'match'), o = layout(L.length, w, p.a.top, p.a.bottom, { N: L.length, mid: h * 0.55 }); return { ...p, top: o.y, bottom: o.y + o.H * L.length }; },
  分类(w, h, look, L) { const { createModel } = at('q-sorting/model.js'), p = where(w, h, 'sorting'), m = createModel({ data: { step: true, bins: [{ id: 'a', label: '找得到' }, { id: 'b', label: '找不到' }], items: opt(L), done: {} }, area: p.a, look, face: 'x', dice: true, measure: byFont, now: () => 0 }); return { ...p, top: m.G.L.top, bottom: m.G.L.bot, z: m.G.L.s }; },
  选字(w, h, look, L) {
    const { Play } = at('q-spell/draw.js'), { Clock } = at('q-kit/clock.js'), p = where(w, h, 'spell'), word = L.join('');
    const m = Play({ canvas: fakeCanvas(10, 10), webgl: false, area: p.a, look, pal: 'default', dice: true, reduced: true, clock: Clock(), out: { set: noop, fire: noop }, data: { q: '捡到的地方？', slots: Array.from(word).map((c, i) => ({ i, kind: 'BLANK', ch: '' })), pool: ['渡', '口', '山', '头'], done: null } }), { B, L: T } = m.state(), D = B.RW / B.W, top = B.y + B.py / D, h1 = B.ph / D;
    return { ...p, top, bottom: T.y + T.h, take: h1 + T.h, left: B.x + (B.px + 36) / D, cell: B.cw / D, tile: T, gap: T.y - top - h1 };
  },
};
const FEW = { 竹简: ['忘了', '迷路了'], 竹简多选: ['车票', '手套'], 两张图: ['钟', '收音机'], 排序: ['车票', '伞', '帽子'], 连线: ['下雨', '锁门'], 分类: ['钥匙', '伞'], 选字: ['渡', '口'] };
for (const [w, h] of SIZES) for (const k of Object.keys(FEW)) test(`${w}×${h} ${k}：东西最少也占到一半以上，在中间偏下`, () => {
  for (const look of LOOKS) {
    const x = K[k](w, h, look, FEW[k]), share = (x.take || x.bottom - x.top) / x.free, mid = (x.top + x.bottom) / 2 / h;
    A.ok(share >= 0.5, `${look} 只占 ${(share * 100).toFixed(0)}%`); A.ok(x.top >= x.stem + 10 && x.bottom <= x.a.bottom + 4, `${look} ${x.top}～${x.bottom}`); A.ok(mid >= 0.5 && mid <= 0.68, `${look} 中心 ${mid.toFixed(3)}`);
    if (k === '选字') { A.ok(x.left >= 60, `起手离左边 ${x.left}`); A.ok(x.gap >= 10); A.ok(x.tile.x >= 60 && x.tile.size >= 66); }
  }
});
test('圆点：题面加圆占到一屏一半上下；一行就写完的短题面放到最宽；圆多的照旧', () => {
  const { Dot } = at('q-dot/engine/model.js'), { pack } = at('q-kit/pack.js'), { colors } = at('q-kit/colors.js');
  for (const [w, h] of SIZES) for (const look of ['stardust', 'survival']) for (const again of [true, false]) for (const [q, n] of [['哪个？', 2], ['她为什么一直没来拿？', 2], ['哪一样，只有她认得？', 5]]) {
    const k = w / 390, s = Object.assign(pack(colors(look, 'default', true), look, 2), { mc: { font: '', measureText(t) { return { width: byFont(this.font, t) }; } } });
    const g = Dot({ S: s, again, edge: 6 / k, side: 64 / k, H: h / k, top: 112 / k, data: { q, options: opt(['忘了', '迷路了', '没收到', '搬走了', '不想来'].slice(0, n)) }, emit: noop }), share = (g.lay.q.h + g.r * 2) / (h / k - 112 / k);
    if (again && n === 2) A.ok(share >= 0.46 || (g.lay.q.L.length === 1 && g.lay.q.z > 95), `${q} ${w} ${share.toFixed(2)} 字 ${g.lay.q.z} 行 ${g.lay.q.L.length} 高 ${g.lay.q.h} 顶 ${g.top} 圆上沿 ${g.hy1}`); A.ok(g.top + g.lay.q.h <= g.hy1 + 1); if (!again || n > 3) A.ok(g.lay.q.z <= 84);
  }
});
test('东西多的、没开掷骰的一处不变', () => {
  const T = at('q-choice/engine/type.js'), { tray } = at('q-spell/model.js'), long = ['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了'];
  for (const [w, h] of SIZES) { const p = where(w, h, 'choice'), avail = p.a.bottom - p.a.top - 27; A.equal(T.roomy(long, avail, w, wide, T.layout(long, avail, w, wide, true)), null); A.equal(T.roomy(['忘了', '迷路了'], avail, 320, wide, T.layout(['忘了', '迷路了'], avail, 320, wide, true)), null); }
  A.deepEqual([tray(8, { w: 390, top: 200, bottom: 800 }, 76, true).co, tray(4, { w: 390, top: 200, bottom: 800 }, 76).co], [4, 4]);
});
