'use strict';
// 两边的箱名换成 19 号：字号、行距、最后一行停在哪；纸条高、句子、线一点没动。node chengyinhub-xcx/tests/playrun/cmp-sorting/words.test.js
// words.gold.json 是换字以前（9f7083a37）同样的题排出来的数。
const A = require('node:assert/strict');
const { test } = require('node:test');
const Q = '../../../pages/playrun/components/q-sorting/';
const { sheet, strips, pathOf, NAME } = require(Q + 'layout.js');

const measure = (f, t) => Array.from(t).reduce((n, c) => n + (c.charCodeAt(0) < 0x2000 ? 0.56 : 1), 0) * Number(/([\d.]+)px/.exec(f)[1]);
const NAMES = ['会响', '会亮的', '能写字的', '穿戴用的呀', '说不准的东西', '渡口末班船上捡到的那些东西', '老站长说过要留到最后一天的那件东西和它的盒子，谁也不许先打开看一眼呀'];
const ITEMS = ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套', '柜台底下压着的那本没有封面的登记簿', '贴了邮票的信', '断了柄的黑伞', '刻着字的钢笔', '褪了色的船票', '掉了漆的纽扣'];
const bins = (n, k) => (k === '混' ? ['会响', '说不准的东西', '会亮的', '能写字的'].slice(0, n) : Array(n).fill(NAMES[k]));
// 几类、名字几个字、几条、多宽
function cases() {
  const out = [];
  [[390, 844], [320, 693], [320, 568]].forEach(([W, h]) => [2, 3, 4].forEach((n) => [0, 1, 2, 3, 4, 5, 6, '混'].forEach((k) => [4, 6, 10].forEach((m) => {
    const b = bins(n, k), top = h === 568 ? 170 : 206;
    out.push([`${W}x${h} ${n} 类 名字${k === '混' ? '长短不一' : ` ${NAMES[k].length} 个字`} ${m} 条`, { measure, W, face: 'x', names: [b[0], b.slice(1).join('\n')], items: ITEMS.slice(0, m).map((label, i) => ({ id: `i${i}`, label })), top, bot: h - 36, fold: h - 2 }]);
  }))));
  return out;
}
const r2 = (v) => Math.round(v * 100) / 100;
// 纸、句子、线：每条的框、断行、字号，和从左右两边绕下来的线
function geo(L) {
  L.rows.forEach((r, i) => { r.side = i % 2 ? -1 : 1; r.gx = L.mid + r.side * (r.w / 2 + 13); });
  const P = pathOf({ L, tip: [L.mid, L.bot + 12], full: true, now: 1 });
  return [L.top, L.bot, L.hh, L.s, L.hs, L.gap, ...L.rows.flatMap((r) => [r.y0, r.y1, r.cx, r.w, r.L.length]), P.length, P.reduce((v, p, i) => v + p[0] * (i + 1) + p[1], 0)].map(r2).join(' ');
}
module.exports = { cases, geo, measure };
if (require.main !== module) return;

const all = cases().map(([k, o]) => [k, o, sheet(o)]);
const tall = (L) => Math.max(...L.hl.map((q) => q.L.length));
const last = (L) => L.nm.y + (tall(L) - 1) * L.nm.pitch;

test('字号 19、多行行距 21：390 宽 2～6 个字都是', () => {
  let n = 0;
  all.forEach(([k, , L]) => { if (!/^390.*(名字 [2-6] 个字|长短不一)/.test(k)) return; n += 1; A.equal(L.nm.px, 19, k); A.match(L.nm.hf, /^600 19px /, k); if (L.hs === 15) A.equal(L.nm.pitch, 21, k); });
  A.ok(n > 50);
});
test('320 宽：离线够远就是 19，近了缩，最小还是原来的 15；不折行', () => {
  const at = (n, face) => sheet({ measure, W: 320, face, names: [NAMES[n - 2], NAMES[n - 2]], items: ITEMS.slice(0, 4).map((label, i) => ({ id: `i${i}`, label })), top: 170, bot: 660, fold: 690 }).nm;
  A.deepEqual([2, 3, 4, 5, 6].map((n) => at(n, 'x').px), [19, 19, 19, 16.5, 15]);
  const paper = [2, 3, 4, 5, 6].map((n) => at(n, 'CyWenKai').px);
  A.equal(paper[0], 19); A.ok(paper[1] >= 17); A.deepEqual(paper.slice(2), [15, 15, 15]);
  [2, 3, 4, 5, 6].forEach((n) => at(n, 'x').hl.forEach((h) => A.equal(h.L.length, 1)));
});
test('390 宽：只有纸本、末世碰到线的才缩，缩到不碰，最小 15；不碰的和星尘、城市一个数都不变', () => {
  const at = (n, look, face) => sheet({ measure, W: 390, face, look, names: [NAMES[n - 2], NAMES[n - 2]], items: ITEMS.slice(0, 4).map((label, i) => ({ id: `i${i}`, label })), top: 206, bot: 808, fold: 842 }), px = (look, face) => [2, 3, 4, 5, 6].map((n) => at(n, look, face).nm.px);
  A.deepEqual(px('paper', 'CyWenKai'), [19, 19, 18, 15.5, 15]); A.deepEqual(px('survival', 'x'), [19, 19, 19, 19, 17.5]);
  ['stardust', 'cyber'].forEach((look) => [2, 3, 4, 5, 6].forEach((n) => A.deepEqual(at(n, look, 'x'), at(n, undefined, 'x'))));
  [2, 3].forEach((n) => A.deepEqual(at(n, 'paper', 'CyWenKai'), at(n, undefined, 'CyWenKai')));
  [4, 5, 6].forEach((n) => { const a = at(n, 'paper', 'CyWenKai'), b = at(n, undefined, 'CyWenKai'); A.deepEqual({ ...a, nm: 0 }, { ...b, nm: 0 }, '只缩字，纸条、句子、线不动'); });
});
test('最后一行停在原来的位置，行数不多', () => all.forEach(([k, , L]) => {
  A.ok(Math.abs(last(L) - (19 + (tall(L) - 0.5) * L.hs * 1.4)) < 0.01, k);
  A.deepEqual(L.nm.hl.map((h) => h.L.join('')), L.hl.map((h) => h.L.join('')), `${k} 切了字`);
  L.nm.hl.forEach((h, i) => A.ok(h.L.length <= L.hl[i].L.length, k));
}));
test('不切字、不压行、不出纸、不碰第一条', () => all.forEach(([k, , L]) => {
  A.ok(L.nm.y - L.nm.px / 2 >= 10.99, `${k} 离纸边 ${L.nm.y - L.nm.px / 2}`);
  A.ok(L.nm.pitch >= L.nm.px * 1.09, `${k} 行压行`);
  A.ok(L.top + last(L) + L.nm.px / 2 <= L.rows[0].y0 - 4, `${k} 压到第一条`);
  const half = L.W / 2 - 42;   // 纸边 24 + 18 到正中
  L.nm.hl.forEach((h) => h.L.forEach((t) => A.ok(measure(L.nm.hf, t) <= half - 14, `${k} 「${t}」碰到线`)));
}));
test('纸条高、句子、线和换字以前一样', () => {
  const gold = require('./words.gold.json');
  A.equal(Object.keys(gold).length, all.length);
  cases().forEach(([k, o]) => A.equal(geo(sheet(o)), gold[k], k));
});
test('亮一半、纸本笔画粗 0.5；拼成整张以后的小标题还是 15 号', () => {
  A.deepEqual(NAME, { px: 19, pitch: 21, fat: { paper: 0.5 }, lit: 0.5 });
  const { L } = strips({ measure, W: 390, face: 'x', bins: [{ id: 'a', label: '会响的' }, { id: 'b', label: '会亮的' }, { id: 'c', label: '能写字的' }], items: ITEMS.slice(0, 3).map((label, i) => ({ id: `i${i}`, label })), placement: { i0: 'a', i1: 'b', i2: 'c' }, top: 200, look: 'paper', sigs: [], now: 1 });
  A.equal(L.nm, undefined); A.match(L.hf, /^600 15px /);
});
// 真的画一遍（二维那条路，和着色器的字图同一个 writeText）：画布上落下的就是 19 号，纸本多描 0.5
test('画出来的就是这个字号，纸本描粗，别的主题不描', () => ['paper', 'stardust', 'survival', 'cyber'].forEach((look) => {
  const { createView } = require(Q + 'draw.js');
  const log = [], c = new Proxy({ canvas: null }, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (t) => ({ width: measure(o.font, t) }) : (...a) => { if (/Text$/.test(k)) log.push([k, a[0], o.font, a[1], a[2], o.lineWidth, o.textAlign]); }), set: (o, k, v) => { o[k] = v; return true; } });
  const canvas = { width: 1, height: 1, getContext: () => c, ownerDocument: null };
  const v = createView({ canvas, box: { x: 0, y: 198, w: 390, h: 640 }, dpr: 2, look, pal: 'default', flat: true });
  const L = sheet({ measure, W: 390, face: 'x', names: ['找得到', '找不到'], items: [{ id: 'a', label: '课本' }], top: 206, bot: 800 });
  v.paint({ L, path: [], fresh: true, ph: 'draw', I: 1, zoom: 1, scroll: 0, out: 0, swap: null, dotR: 0, fy: 0, now: 0 });
  const at = (k) => log.filter((q) => q[0] === k && /^找/.test(q[1])).map(([, t, f, x, y, w, a]) => [t, f, x, y, k === 'strokeText' ? w : 0, a]);
  const want = (w) => [['找得到', '600 19px x', 42, 45.5, w, 'left'], ['找不到', '600 19px x', 348, 45.5, w, 'right']];
  A.deepEqual(at('fillText'), want(0)); A.deepEqual(at('strokeText'), look === 'paper' ? want(0.5) : []);
}));
