'use strict';
// 安卓从屏边往里划就是返回：要横着划的题，起手处都离屏边 76（320 宽放不下的 64）。node --test tests/playrun/q-edge/lead.test.js
const { test } = require('node:test');
const A = require('node:assert/strict');
const { kinds, LOOKS, WIDTHS, LONG } = require('./starts.js');
const { SAFE, TIGHT } = require('../../../pages/playrun/components/q-kit/lead.js');
const { EDGE } = require('../../../pages/playrun/components/q-kit/touch.js');
const K = kinds(), E = 0.01, INSIDE = 30;   // 从 30 划进来：在 touch.js 的 24 以外，题里照样收得到
const loose = ['spell', 'table', 'dot'];     // 320 宽放不下 76 的三种
const line = (k, w) => (w < 350 && loose.includes(k) ? TIGHT : SAFE);
A.deepEqual([SAFE, TIGHT], [76, 64]); A.ok(INSIDE > EDGE);

for (const look of LOOKS) test(`${look}：每种题、五种屏宽，起手处都在线里`, () => {
  for (const w of WIDTHS) for (const k of Object.keys(K)) {
    const s = K[k](look, w), min = line(k, w) - E;
    if (k !== 'match') A.ok(s.left >= min, `${k} ${w} 左 ${s.left}`);
    if (s.right != null) A.ok(s.right >= min, `${k} ${w} 右 ${s.right}`);
    if (k === 'spell') A.ok(s.tray >= min && s.trayRight >= min && s.tile >= 44, `字块 ${w} ${s.tray} ${s.trayRight} ${s.tile}`);
    if (s.over) A.ok(s.over <= w - 20, `${k} ${w} 右边出去了 ${s.over}`);
  }
});

test('没开掷骰的：剧情起笔、选字的匾也过线（真机 51、89、87），字块盘、竹简、证据表是原来的数', () => {
  for (const look of LOOKS) {
    A.equal(K.story(look, 390, false).left, SAFE);
    const s = K.spell(look, 390, false); A.deepEqual([s.B.co, s.B.ro, s.tray, s.tile], [3, 2, 48, 66]); A.ok(s.left >= SAFE - E);
    A.equal(K.multi(look, 390, false).left, 48); A.equal(K.table(look, 390, false).left, 25);
    A.ok(Math.abs(K.dot(look, 390, false).left - (195 - 134)) < 0.5);
    A.ok(K.image(look, 390, false).left < 50);
  }
});

test('剧情：最长的选项五种屏宽都排得下，字不小于 13.5，右边不出版心', () => {
  for (const look of LOOKS) for (const w of WIDTHS) { const s = K.story(look, w, true, [LONG, LONG.slice(0, 20)]); A.ok(s.fits, `${w} 排不下`); A.ok(s.fs >= 13.5); A.ok(s.over <= w - (w < 350 ? 24 : 28) + 0.5, `${w} ${s.over}`); }
});
for (const from of [SAFE, INSIDE]) test(`剧情：从 ${from} 起手往右一口气写完就交`, () => {
  for (const look of LOOKS) for (const w of WIDTHS) {
    const s = K.story(look, w), r = s.m.z.m.o[1], y = r.y + r.lh / 2;
    A.equal(s.m.down([from, y]), true);
    for (let x = from; x < r.lines[0].x + r.L + 10; x += 4) { s.m.move([x, y]); s.c.go(1 / 60); }
    s.c.go(1); s.m.up(); s.c.go(1);
    A.deepEqual(s.got, [{ index: 1 }], `${look} ${w}`);
  }
});
test('剧情：写好的那句挪到页顶时还在同一列，不横着跳', () => {
  const s = K.story('paper', 360), x = s.m.z.m.o[0].lines[0].x;
  s.m.tap(0); s.c.go(2); s.m.next({ stepId: 'b', q: '', body: '门开了一条缝。', options: [{ id: 'c', label: '进去' }, { id: 'd', label: '等一等' }], hints: [] }); s.c.go(4);
  A.equal(s.m.z.prev.lines[0].x, x); A.ok(s.m.z.m.o[0].lines[0].x >= SAFE);   // 下一段的短选项自己往中间挪（q-long），不跟上一句同列
});

for (const from of [SAFE, INSIDE]) test(`选字：从 ${from} 起手来回擦，三个空都擦开、交上`, () => {
  for (const [look, w] of from === SAFE ? LOOKS.map((l) => [l, 360]) : [['paper', 320], ['cyber', 407]]) {
    const s = K.spell(look, w), { m, clock, B, D } = s;
    clock.adv(1); ['物', '领', '处'].forEach((c) => m.tiles.tap(m.model.tiles.findIndex((b) => b.t === c && !b.v)));
    const top = B.y + (B.py + 13 * D) / D, h = B.ro * B.ch / D, a = Math.max(from, w < 350 && from === SAFE ? TIGHT : from), b = w - a;
    A.ok(m.board.down(a, top + 4));
    for (let y = 4, back = false; y < h; y += 7, back = !back) for (let i = 0; i <= 20; i += 1) { m.board.move(back ? b - (b - a) * i / 20 : a + (b - a) * i / 20, top + y); clock.adv(1 / 60); }
    m.board.up(); clock.adv(2);
    const got = s.log.filter((q) => q[0] === 'answer');
    A.equal(got.length, 1, `${look} ${w} 没交上`); A.deepEqual(Object.values(got[0][1].answer.picks), ['物', '领', '处']);
  }
});
test('选字：一格字不小于 36，长句、字块多、矮屏都算；五个字分两行', () => {
  for (const w of WIDTHS) {
    const s = K.spell('paper', w); A.deepEqual([s.B.co, s.B.ro], [3, 2]); A.ok(s.cell >= 60);
    const l = K.spell('survival', w, true, '末班船停了十一年座位上的录音机还在转', [1, 4, 6, 9, 13, 16], Array.from('桥头车站山上口河对岸灯等着有')); A.ok(l.cell >= 36, `${w} ${l.cell}`); A.ok(l.left >= line('spell', w) - E);
  }
});
for (const from of [SAFE, INSIDE]) test(`竹简多选、证据表：从 ${from} 起手往右，抽出来、划掉`, () => {
  for (const look of LOOKS) for (const w of WIDTHS) {
    const s = K.multi(look, w), r = s.m.g.rows[1], y = r.y + 10; s.m.down(1, from, y); for (let x = from; x < from + 60; x += 5) { s.m.move(1, x, y); s.c.go(1 / 60); } s.m.up(1); A.deepEqual(s.m.picks(), [1], `${look} ${w}`);
    const t = K.table(look, w), ty = t.L.body + t.L.rows[2].y + 10; t.m.down(1, from, ty); for (let x = from; x < from + t.L.w * 0.35; x += 5) { t.m.move(1, x, ty); t.c.go(1 / 60); } t.m.up(1); A.equal(t.m.g.rows[2].struck, true, `${look} ${w}`);
  }
});
test('句号：两到六个圆，圆心都在线里；最左那个从圆心起手，绕到最底下松手就交', () => {
  for (const look of LOOKS) for (const w of WIDTHS) for (let n = 2; n <= 6; n += 1) {
    const s = K.dot(look, w, true, n), { g, k } = s;
    A.ok(s.left >= line('dot', w) - E && s.right >= line('dot', w) - E, `${n} 个 ${w} ${s.left}`);
    const q = g.live().slice().sort((a, b) => g.pos(a)[0] - g.pos(b)[0])[0], p = g.pos(q), a0 = Math.atan2(p[1] - g.C, p[0] - 195), R = Math.hypot(p[0] - 195, p[1] - g.C); let turn = Math.PI / 2 - a0; if (turn < -Math.PI) turn += 2 * Math.PI;
    A.ok(p[0] * k >= line('dot', w) - E); A.ok(g.down([p[0], p[1]]));
    for (let i = 1; i <= 40; i += 1) { const a = a0 + turn * i / 40; g.move([195 + Math.cos(a) * R, g.C + Math.sin(a) * R]); s.go(1 / 60); }
    g.up(); s.go(1); A.deepEqual(s.got, [{ index: q.i }], `${look} ${w} ${n} 个`);
  }
});
test('选图：两到六张，示范从线里起笔；照着它从那里起手绕一圈，算圈上', () => {
  for (const look of LOOKS) for (const w of WIDTHS) for (const n of [2, 4, 6]) { const s = K.image(look, w, true, n); A.ok(s.left >= SAFE - E && s.right >= SAFE - E, `${n} 张 ${w} ${s.left} ${s.right}`); }
  const S = require('../../../pages/playrun/components/q-image/engine/shape.js');
  for (const w of WIDTHS) { const s = K.image('paper', w), P = S.ring(s.m.g.R[0], 0, 60, 1, [SAFE, w - SAFE]); s.c.go(3); s.m.down(1, P[0]); P.slice(1).forEach((p) => { s.m.move(1, p); s.c.go(1 / 30); }); s.m.up(1); A.deepEqual(s.got, [0], String(w)); }
});
test('分类：半路松手，线头停在线里、不改刚划过的几条；从线头接着往另一边划照样算', () => {
  for (const look of LOOKS) for (const w of WIDTHS) { const s = K.sorting(look, w); A.deepEqual(s.sides, [-1, 1, -1, 0], `${look} ${w}`); s.tips.forEach((x) => A.ok(x >= SAFE - E && x <= w - SAFE + E, `${w} ${x}`)); }
});
