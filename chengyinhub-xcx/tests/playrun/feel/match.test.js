'use strict';
// 连线的手感：假时钟一帧一帧量。node --test chengyinhub-xcx/tests/playrun/feel/match.test.js ；加 SAY=1 打出毫秒数
const test = require('node:test'), assert = require('node:assert');
const { createModel, TOUCH } = require('../../../pages/playrun/components/q-match/engine/model.js');
const MATS = ['stardust', 'paper', 'survival', 'cyber'], N = 4, SN = 5, H = 100, XS = 186, F = 1000 / 60;
const say = (...a) => { if (process.env.SAY) console.log(...a); };

function game(mat) {
  const log = [], m = createModel({ mat, N, SN, H, xs: XS, sw: 356, y: 60, step: true, rand: () => 0.5, kick() {}, moved() {}, all() {}, busy() {}, count() {}, bite: (k, i) => log.push(['ask', t, k, i]), settle: (d) => log.push(['settle', t, d.ok]), feel: (n) => log.push(['feel', t, n]) });
  let t = 5000;
  const run = (ms, each) => { let go = true; for (let i = Math.round(ms / F); i > 0; i -= 1) { t += F; go = m.step(F / 1000, t / 1000); if (each) each(t); } return go; };
  run(1600);
  // 把第 i 条拖到第 k 行推上去，贴住就停手，keep 不放
  const push = (i, k, keep) => { const y0 = (m.g.S[i].slot + 0.5) * H, y1 = (k + 0.5) * H; m.down(1, [280, y0]); for (let n = 1; n <= 12; n += 1) { m.move(1, [280, y0 + (y1 - y0) * n / 12]); run(F); } run(250); for (let n = 1; n <= 10; n += 1) { m.move(1, [280 - 3 * n, y1]); run(F); } for (let n = 0; n < 60 && !log.some((q) => q[0] === 'ask' && q[2] === k); n += 1) run(F); if (!keep) m.up(1); };
  return { m, log, run, push, now: () => t, last: (n) => log.filter((q) => q[0] === n).slice(-1)[0] };
}
/** 这一刻会画出来的数：每条在哪、多高、多歪，每一行潮不潮、亮不亮，左边那张，相纸的水圈 */
const pic = (m) => { const { g } = m; const drops = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => g.dr[i * 4 + 3] > 0 && g.T - g.dr[i * 4 + 2] < 2.6).map((i) => [i, (g.T - g.dr[i * 4 + 2]) * 300]); return { px: g.S.flatMap((s) => [s.x, s.y, s.r * 90, s.up * 15]).concat(g.lx, drops.flat()), look: g.R.flatMap((r) => { const z = m.look(r); return [z.near * 10, z.wet / 2, z.bl, z.bad * 10, z.fl * 10]; }) }; };
const m0 = (g) => g.m.look(g.m.g.R[0]);
const far = (a, b) => Math.max(...['px', 'look'].map((k) => (a[k].length === b[k].length ? Math.max(0, ...a[k].map((v, i) => Math.abs(v - b[k][i]))) : 99)));

test('手碰到能动的一条、碰到左边，50 毫秒内画面就变', () => {
  MATS.forEach((mat) => [['右边一条', [280, 50]], ['左边那张', [60, 50]]].forEach(([who, p]) => {
    const a = game(mat), b = game(mat); a.m.down(1, p); let ms = 0; while (ms < 1000) { a.run(F); b.run(F); ms += F; if (far(pic(a.m), pic(b.m)) >= 0.5) break; }
    say(`${mat} 按住${who} → ${ms >= 1000 ? '一直不动' : Math.round(ms) + ' 毫秒'}`); assert.ok(ms <= 50.1, `${mat} ${who} ${ms}`);
    const s = a.m.g.S.find((q) => q.slot === 0); assert.ok(Math.abs(s.x - b.m.g.S.find((q) => q.slot === 0).x) < 4, '按下去挪得太远');
  }));
});

test('拖着走，跟手不比网页慢：弹簧收得更紧，差的像素不比网页多', () => {
  // 网页 kinds/match/kind.js loop()：拿着时四种材料的 [劲, 阻]，一帧分三小步
  const Q = { stardust: [260, 25], paper: [440, 35], survival: [300, 32], cyber: [900, 56] };
  MATS.forEach((mat) => {
    const g = game(mat), y0 = (g.m.g.S[4].slot + 0.5) * H, s = g.m.g.S[4]; let web = { x: s.x, v: s.vx }, most = 0, gap = 0; const at0 = s.x;
    g.m.down(1, [300, y0]);
    for (let n = 1; n <= 30; n += 1) { const dx = 2 * n; g.m.move(1, [300 + dx, y0]); g.run(F); for (let k = 0; k < 3; k += 1) { web.v += ((at0 + (dx > 5 ? dx : 0) - web.x) * Q[mat][0] - web.v * Q[mat][1]) * (F / 3000); web.x += web.v * (F / 3000); } gap = Math.max(gap, Math.abs(at0 + dx - s.x)); most = Math.max(most, Math.abs(at0 + dx - web.x)); }
    say(`${mat} 每秒 120 像素：我们最多差 ${gap.toFixed(1)}，网页 ${most.toFixed(1)}`); assert.ok(gap <= most + 0.3);
  });
});

test('等结果 8 秒：贴住了一个像素都不挪，0.6 秒以后只有明暗在变，看不出对错', () => {
  MATS.forEach((mat) => {
    const g = game(mat); g.push(1, 0); g.run(350); const s = g.m.g.S[1], home = [s.x, s.y], dim = []; let off = 0, slide = 0; const all = () => g.m.g.S.flatMap((q) => [q.x, q.y, q.r * 90]).concat(g.m.g.lx), rest = all();
    g.run(8000, () => { off = Math.max(off, Math.abs(s.x - home[0]), Math.abs(s.y - home[1])); all().forEach((v, i) => { slide = Math.max(slide, Math.abs(v - rest[i])); }); dim.push(m0(g).dim); });
    say(`${mat} 离松手的地方 ${off.toFixed(3)} 像素，全部条 ${slide.toFixed(3)}，明暗 ${Math.min(...dim).toFixed(2)}～${Math.max(...dim).toFixed(2)}`);
    assert.ok(off < 0.01 && slide < 0.01, `${mat} 挪了 ${off} ${slide}`); assert.ok(Math.min(...dim) < 0.05 && Math.max(...dim) > 0.95, `${mat} 没有明暗`); assert.ok(dim.slice(1).every((v, i) => Math.abs(v - dim[i]) < 0.03), '明暗变得太快'); assert.strictEqual(g.m.g.R[0].tv, 0);
  });
});

test('答错：先坏、再弹开、再出那句话；和网页差不超过一帧', () => {
  const TELL = { paper: 600, survival: 600, stardust: 600, cyber: 800 };   // 网页 say() 里 x.wrong(null, 秒)，let_() 在坏掉以后 220 毫秒
  MATS.forEach((mat) => {
    const g = game(mat); g.push(1, 0); g.run(900); const t0 = g.now(); g.m.receive({ ok: false, rows: [0] }); g.run(3500);
    const at = (n, k) => { const q = g.log.filter((x) => x[0] === n && x[1] > t0 && (k == null || x[2] === k))[0]; return q ? q[1] - t0 : NaN; }, bad = at('feel', 'wrong'), go = at('feel', 'touch'), words = at('settle');
    say(`${mat} 回来到坏掉 ${Math.round(bad)}，弹开 ${Math.round(go)}，说完 ${Math.round(words)} 毫秒；网页从坏掉数：弹开 220，那句话 ${TELL[mat]}`);
    assert.ok(bad <= 2 * F && Math.abs(go - bad - 220) <= 2 * F && Math.abs(words - bad - TELL[mat]) <= 2 * F, `${mat} ${bad} ${go} ${words}`); assert.ok(g.m.g.S[1].x > 10, '没弹回去');
  });
});

test('没人碰、不在等：一帧都不画（相纸在药水里漂，网页也一直漂）', () => {
  MATS.forEach((mat) => { const g = game(mat); g.run(4000); assert.strictEqual(g.run(F), mat === 'stardust', mat); });
});
