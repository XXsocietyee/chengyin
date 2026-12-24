'use strict';
// 圆形句号，圆里选项的换行：连着的英文数字不切开、标点不在行首、最后一行不剩一个字、字不出圆；网页排得好的一个字都不变。
// node chengyinhub-xcx/tests/playrun/cmp-tail/dot.test.js
const A = require('node:assert/strict');
const { test } = require('node:test');
const D = '../../../pages/playrun/components/';
const { Dot } = require(`${D}q-dot/engine/model.js`);
const { opt, round } = require(`${D}q-dot/engine/type.js`);
const { pack } = require(`${D}q-kit/pack.js`);
const { colors } = require(`${D}q-kit/colors.js`);

const one = (c) => (/[\u2e80-\uffef“”‘’…—]/.test(c) ? 1 : /[A-Z]/.test(c) ? 0.68 : 0.56);
const wide = (s) => Array.from(s).reduce((n, c) => n + one(c), 0);
const S = (look) => Object.assign(pack(colors(look, 'default'), look, 2), { mc: { font: '', measureText(t) { return { width: wide(t) * Number(/([\d.]+)px/.exec(this.font)[1]) }; } } });
const cs = (n) => Array.from('登记簿最后一页写过的那句话没有人再提起过它了').slice(0, Math.max(1, n)).join('');
const TEXT = new Set();
for (let n = 4; n <= 20; n += 1) [cs(n), `${cs(n - 1)}。`, `${cs(n - 6)}（老站长）`, `${cs(n - 5)}1998年`, `${cs(n - 5)}12:45`, `${cs(n - 5)}1,200`, `${cs(n - 6)}3/4 张`, `${cs(n - 8)}Polaroid`, `Polaroid${cs(n - 8)}`, `“${cs(n - 6)}”，她说。`, `${cs(n - 7)}，12:45 开`, `${cs(n - 2)}……`, `${cs(n - 3)}·末班`, `2026/12/24${cs(n - 10)}`, 'Photographic'.repeat(2).slice(0, n), `constructor${cs(n - 11)}`].forEach((t) => { if (Array.from(t).length >= 4 && Array.from(t).length <= 20) TEXT.add(t); });
const RUNS = /Polaroid|constructor|Photo[a-zA-Z]*|1998|12:45|1,200|3\/4|2026\/12\/24/g;
const rows = (f) => f.L.map((l) => l[0]);

<<<<<<< Updated upstream
// 390 和 320 宽、两种高、长短两种题面、圆从 1 个到 6 个
[[390, 844], [320, 568], [320, 693]].forEach(([w, h]) => test(`${w}×${h}：4 到 20 个字，四条规矩都守`, () => {
  ['stardust', 'survival'].forEach((look) => { const s = S(look); ['哪一样，只有她认得？', `${cs(20)}，${cs(20)}？`].forEach((q) => { for (let n = 1; n <= 6; n += 1) TEXT.forEach((t) => {
=======
// 390 和 320 宽、两种高、长短两种题面、圆从 1 个到 6 个（长题面只量 4 个）
[[390, 844], [320, 568], [320, 693]].forEach(([w, h]) => test(`${w}×${h}：4 到 20 个字，四条规矩都守`, () => {
  ['stardust', 'survival'].forEach((look) => { const s = S(look); ['哪一样，只有她认得？', `${cs(20)}，${cs(20)}？`].forEach((q) => { for (let n = q.length > 20 ? 4 : 1; n <= (q.length > 20 ? 4 : 6); n += 1) TEXT.forEach((t) => {
>>>>>>> Stashed changes
    const g = Dot({ S: s, H: (h * 390) / w, top: 112, data: { q, options: Array.from({ length: n }, (_, i) => ({ id: `o${i}`, label: i ? '半张船票' : t })) } });
    const { f } = g.o[0]; const L = rows(f); const say = `${n} 个圆 ${f.z}px ${L.join('/')}`;
    A.equal(L.join('').replace(/\s/g, ''), t.replace(/\s/g, ''), `丢字 ${say}`);
    (t.match(RUNS) || []).forEach((r) => A.ok(L.some((l) => l.includes(r)), `切开了 ${say}`));
    if (L.length > 1) {
      A.ok(L.slice(1).every((l) => !/^[，。、；：！？）」』》”’…·,.;:!?)]/.test(l)), `标点在行首 ${say}`);
      A.ok(L[L.length - 1].replace(/[\s，。、；：！？）」』》”’…·,.;:!?)]/g, '').length > 1, `剩一个字 ${say}`);
    }
    A.ok(f.L.every((l, i) => Math.hypot((wide(l[0]) * f.z) / 2, Math.abs(i - (L.length - 1) / 2) * f.lh + f.z / 2) <= g.r), `出圆 ${say}`);
  }); }); });
}));

test('网页排得好的照旧，一个字、一号字都不变', () => {
  const s = S('stardust');
  ['窗边的灯', '半张船票', '带子里的那句话', '登记簿', '阿禾（修表的）', '一把铜钥匙', 'The last ship'].forEach((t) => [[128, 54], [88, 40], [63, 28]].forEach(([r, z]) => A.deepEqual(round(s, t, r * 1.46, r * 1.2, z, 9.5), opt(s, t, r * 1.46, r * 1.2, z, 9.5), t)));
  A.deepEqual(rows(opt(s, '登记簿最后一页写过。', 146, 120, 48, 9.5)).pop(), '过。', '网页这一句会剩一个字');
});
