'use strict';
// node chengyinhub-xcx/tests/playrun/sizes/sizes.test.js   判定的规矩，和这一轮改过的四处
const assert = require('assert'), eq = assert.deepStrictEqual, C = '../../../pages/playrun/components/';
const { check, sum, real } = require('./rules.js'), { make, pool } = require('./kits.js'), Q = require('./题.json');
const { layout } = require(C + 'q-order/layout.js'), pet = require(C + 'q-match/pet.js'); let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const line = (o) => Object.assign({ g: '题面#1', name: '题面', i: 0, n: 1, t: '山水风云', x: 28, y: 100, w: 80, h: 20, z: 20 }, o), scr = (o) => Object.assign({ W: 390, H: 844, items: [], btns: [], at: '开题' }, o), kinds = (r) => check(r).map((x) => x[0]);

t('好的一屏什么都不报', () => eq(check(scr({ items: [line(), line({ g: '那句话#2', name: '那句话', y: 140 })], btns: [{ name: '继续', solid: true, x: 28, y: 760, w: 334, h: 52 }] })), []));
t('出屏、切掉、太小、末行一个字、压字、压按钮、宠物，各报各的', () => {
  eq(kinds(scr({ items: [line({ x: 330 })] })), ['字出屏']); eq(kinds(scr({ items: [line({ clip: { x: 0, y: 0, w: 390, h: 110 } })] })), ['字切掉']); eq(kinds(scr({ items: [line({ z: 10 })] })), ['字太小']);
  eq(kinds(scr({ items: [line(), line({ i: 1, n: 2, t: '山。', y: 130, w: 40 })] })), ['末行只剩一个字']); eq(kinds(scr({ items: [line(), line({ g: '回复#2', name: '回复', y: 110 })] })), ['字压字']);
  eq(kinds(scr({ items: [line()], btns: [{ name: '继续', solid: true, x: 0, y: 90, w: 300, h: 52 }] })), ['字压按钮']); eq(kinds(scr({ items: [line({ pet: 9 })] })), ['宠物压字']); eq(kinds(scr({ btns: [{ name: '提示按钮', solid: true, x: 60, y: 50, w: 60, h: 30 }] })), ['能点的小于 44']);
});
t('气泡：右 35、最宽 327、两行、离底 104～120；320 同一份数缩到 257', () => {
  const go = { name: '继续', solid: true, x: 28, y: 748, w: 264, h: 52 }, b = (o, w = 390) => scr({ W: w, H: w === 390 ? 844 : 693, btns: [w === 390 ? go : Object.assign({}, go, { y: 621 })], bub: Object.assign({ x: 155, y: 684, w: 200, h: 40, lines: 1, low: true }, o) });
  eq(kinds(b({})), []); eq(kinds(b({ x: 145 })), ['气泡右边不是 35']); eq(kinds(b({ x: 15, w: 340 })), ['气泡太宽']); eq(kinds(b({ lines: 3 })), ['气泡多于两行']); eq(kinds(b({ y: 660 })), ['气泡离底不对']); eq(kinds(b({ x: 25, w: 260, y: 560 }, 320)).includes('气泡太宽'), true);
});
t('答案匾被底板、气泡盖住', () => { const s = { x: 40, y: 200, w: 300, h: 200 }; eq(kinds(scr({ sheet: s, plate: { x: 16, y: 180, w: 358, h: 40 } })), ['答案匾被盖']); eq(kinds(scr({ sheet: s, bub: { x: 100, y: 380, w: 120, h: 40, lines: 1 } })), ['答案匾被盖']); });
t('只闪过一刻的不算，留最重的一次', () => { const a = scr({ items: [line({ x: 330 })] }), b = scr({ items: [line({ x: 340 })] }), z = scr({ items: [line()] }); eq(sum([z, a, z, z]), []); eq(sum([z, a, b, z]).map((x) => [x.k, x.d, x.shot]), [['字出屏', 30, 2]]); });
t('126 道都装得进来：答案在字块里，答错挑得出一项', () => { eq(Q.length, 126); Q.forEach((q) => { const m = make(q, 'paper'); if (q.k === 'spell') { const p = pool(q); eq(p.length, q.pool.length); const left = p.slice(); Array.from(q.ans).forEach((c) => { const i = left.indexOf(c); assert.ok(i >= 0, `${q.id} 少 ${c}`); left.splice(i, 1); }); } if (q.k === 'choice') assert.ok(m.right >= 0 && m.wrong !== m.right && (m.wrong >= 0 || m.kit.judge === false)); if (q.k === 'branch') assert.ok(m.next[m.next.length - 1].ended); }); });

/* 改过的 */
const em = (f, s) => { const z = Number(/([\d.]+)px/.exec(f)[1]); return Array.from(s).reduce((a, c) => a + (c < '\u2000' ? 0.56 : 1) * z, 0); };
t('排序没有大词：行尾的标点不探出条；末行不只剩一个字加标点', () => Q.filter((q) => q.k === 'sort').forEach((q) => [[390, 200, 806], [320, 190, 677]].forEach(([w, top, bottom]) => ['paper', 'survival', 'cyber', 'stardust'].forEach((m) => {
  const G = layout(q.o, { w, h: w === 390 ? 844 : 693, top, bottom }, m, 'serif', em, true); if (G.fs < 12.5) return;
  G.L.forEach((L) => { L.forEach((s) => assert.ok(G.tx + em(G.font, s) <= G.W - 3.9, `${q.id} ${m} ${w} ${s}`)); if (L.length > 1) assert.ok(real(L[L.length - 1]) > 1, `${q.id} ${m} ${w} ${L}`); });
}))));
t('连线 320：底下没空，头跟着往下缩；390 照旧', () => { const a = (w, h) => ({ w, h }); eq(pet.spot(a(320, 693), { low: 683 }).bottom, -34); eq(pet.spot(a(320, 693), { low: 648 }).bottom, 0); eq(pet.spot(a(390, 844), { low: 830 }).bottom, 0); });
t('选择：错的那句末行不只剩一个字，能换行', () => { const fs = require('fs'), d = require.resolve(C + 'q-choice/index.js'); assert.ok(/\.qc__said \{[^}]*pre-wrap/.test(fs.readFileSync(d.replace('.js', '.wxss'), 'utf8'))); assert.ok(/tail\(this\.bad/.test(fs.readFileSync(d, 'utf8'))); const { tail } = require(C + 'q-shell/layout.js'); eq(tail('山水风云花木石火金玉春夏秋冬东西南北上下左右。', 21 * 14.5, 14.5).split('\n').pop(), '左右。'); });
console.log(n + ' 项全过');
