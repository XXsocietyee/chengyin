#!/usr/bin/env node
'use strict';
// 分类逐格对：左网页右小程序。
//   git worktree add ../proto origin/proto/dice-run
//   node tests/playrun/cmp-sorting/cmp.js paper [配色] [--way three] [--out 目录] [--raw 目录] [--gate 目录：另存七张原尺寸单格] [--burst 目录：只拍判错后 400 毫秒的连续帧；加 --from 掉心：两边各从自己掉心那一刻数]
// 不带 --way：两类，先分错再分对。--way three：三类，看两轮之间和最后拼整张。
// 每格的毫秒从哪数：开场从题打开；能动以后从能动；拖从手按下；错、对从判出来那一帧；读从成品开始往上走。
const path = require('path');
const { both, sheet, gate, strip, jolt, gaps, args, raw } = require('./lib.js');
const A = args(path.join(__dirname, 'shots')), three = A.way === 'three';

const pick = '(G, x) => { const r = (v) => Math.round(v * 100) / 100, L = G.L; return Object.assign({ ph: G.ph, 轮: G.round, 线头: G.tip.map(r), 裂: r(G.k), 绷: r(G.strain), 裂到: r(G.fy), 亮: r(G.fs / (G.maxLen || 1)), 金: r(G.gold), 圆点: r(x.dot), 让开: L.rows.map((q) => r(q.off)), 线: L.rows.map((q) => (q.side ? r(q.gx) : 0)), 裂纹: L.rows.map((q) => r(q.hot)), 行: L.rows.map((q) => r(q.y0)), 字号: L.s, 纸: [r(L.top), r(L.bot)], 左右: [r(G.dl[0]), r(G.dr[0])] }, x.more); }';
const state = {
  proto: `(() => { const X = JN.X(); if (!X) return { ph: 'shut' }; if (X.ph === 'read' || X.ph === 'end') return { ph: X.ph }; const G = X.ph === 'play' && JN.test.sorting.G(); if (!G) return { ph: 'in' }; return (${pick})(G, { dot: G.dr_, more: (() => { const c = document.querySelector('.so-c'), f = document.querySelector('.so-f'), o = (e) => Math.round(Number(getComputedStyle(e).opacity) * 100) / 100; return f ? { ph: '拼', 旧淡: o(c), 淡: o(f), 裂到: 0, 亮: 0, 让开: 0, 线: 0, 裂纹: 0, 行: 0, 字号: 0, 纸: 0 } : { 淡: Math.round(G.I * o(c) * 100) / 100 }; })() }); })()`,
  shell: `(() => { const v = SHOT.live.s._m.view(), k = SHOT.live.kid(), G = k && k._e && k._e.model.G; if (v.ph === 'read') return { ph: 'read' }; if (!G) return { ph: 'in' }; return (${pick})(G, { dot: G.dotR, more: G.paths ? { ph: '拼', 旧淡: G.swap == null ? 0 : Math.round(G.under * 100) / 100, 淡: Math.round(G.I * 100) / 100, 裂到: 0, 亮: 0, 让开: 0, 线: 0, 裂纹: 0, 行: 0, 字号: 0, 纸: 0 } : { 淡: Math.round(G.I * 100) / 100 } }); })()`,
};
const BINS = ['找得到', '找不到', '说不准'], ITEMS = [['写着名字的课本', 0], ['磨花了的硬币', 1], ['绣着地址的手帕', 0], ['单只的旧手套', 2]], OK = '手帕上绣的是阿禾的地址：河对岸，十七号。';

// 手怎么走照网页 quiz.js：从线头起，对的那边绕，走过底边；再横着拉
const line = async (S, wrong) => { const g = await S.page.evaluate((p) => { const G = p ? JN.test.sorting.G() : SHOT.live.kid()._e.model.G, cls = p ? null : { 课本: 0, 硬币: 1, 手帕: 0, 手套: window.CMP.kit ? 2 : 1 }; return { tip: [G.tip[0], G.tip[1]], lock: G.lock, rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w, ok: (p ? r.cls : cls[Object.keys(cls).find((k) => r.t.includes(k))]) === G.round ? 1 : -1 })) }; }, S.isP); const P = [g.tip]; g.rows.forEach((r, k) => { if (k < g.lock) return; const x = r.cx + (k === wrong ? -r.ok : r.ok) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[g.rows.length - 1].y1 + 60]); return P; };
const PULL = [[120, 480], [385, 480]], LOW = [[120, 340], [385, 340]];   // 第二轮纸矮，手也放高一点
const can = (s) => s.ph === 'draw';

async function two(S) {
  S.zero(); await S.at(300, '开场一'); await S.at(600, '开场二'); await S.at(900, '开场三');
  await S.until(can, '能动'); await S.at(300, '能动'); await S.at(2000, '能动两秒'); await S.at(3050, '示范起'); await S.at(3850, '示范最大'); await S.at(6350, '示范左边'); await S.at(7600, '示范完');
  await S.drag(await line(S, 3), 1800, { 0.5: '划到一半' }); await S.go(300);
  const up = await S.drag(PULL, 1000, { 0.45: '拉到一半' }, true, (s) => s.ph === 'held'); await S.at(17, '判错'); await S.at(250, '错 0.25'); await S.at(500, '错 0.5'); await up(); await S.at(1000, '错 1'); await S.at(2000, '错 2'); await S.at(3000, '错 3');
  await S.go(2000); await S.drag(await line(S), 900); await S.go(200); const up2 = await S.drag(PULL, 1000, {}, true, (s) => s.ph === 'done'); await S.at(17, '判对'); await up2(); await S.at(500, '对 0.5'); await S.at(1000, '对 1'); await S.at(1650, '对 1.65');
  await S.until((s) => s.ph === 'read', '读回复'); await S.at(300, '上移'); await S.at(1000, '回复 1'); await S.at(2000, '回复 2'); await S.at(3500, '站定');
}
// 只拍判错那一下的连续帧
async function burst(S) { await S.until(can, '能动'); await S.go(1500); await S.calm(); await S.drag(await line(S, 3), 1800); await S.go(300); const up = await S.drag(PULL, 1000, {}, true, (s) => (A.from === '掉心' ? s.抖 : s.ph === 'held')); await S.burst(); await up(); await S.more(); }
async function rounds(S) {
  S.zero(); await S.until(can, '能动'); await S.at(500, '三类打开'); await S.drag(await line(S), 1200); await S.go(200); const up = await S.drag(PULL, 900, {}, true, (s) => s.ph === 'done'); await up(); await S.at(1000, '一轮 1'); await S.at(1700, '一轮 1.7'); await S.at(1900, '一轮 1.9'); await S.at(2050, '一轮 2.05'); await S.until((s) => s.轮 === 1 && s.ph === 'draw', '第二轮'); await S.at(33, '二轮 0'); await S.at(200, '二轮 0.2');
  const P = await line(S); await S.drag(P, 900, { 0.12: '二轮第一笔', 0.5: '二轮划一半' }); await S.go(200); const up2 = await S.drag(LOW, 900, {}, true, (s) => s.ph === 'done'); await up2(); await S.at(1000, '二轮 1'); await S.at(1650, '拼 1.65'); await S.at(1800, '拼 1.8'); await S.at(1900, '拼 1.9'); await S.at(2000, '拼 2'); await S.at(2150, '拼 2.15'); await S.at(2400, '拼 2.4');
  await S.until((s) => s.ph === 'read', '读回复'); await S.at(300, '上移'); await S.at(3000, '站定');
}

(async () => {
  const o = Object.assign({ kind: 'sorting', state, walk: A.burst ? burst : three ? rounds : two }, A);
  if (three) { o.mine = { k: 'sorting', q: '哪些还找得到主人？', b: BINS, o: ITEMS, ok: OK, no: '有一件放错了边。', h: ['看看上面有没有字。'] }; o.kit = { kit: {}, answer: { cats: ['b1', 'b2', 'b3'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b3' } } }; }
  const r = await both(o);
  if (A.burst) { await r.close(); if (r.bad.length) throw r.bad[0]; console.log(await strip(r.P, r.H, path.join(path.resolve(A.burst), `${A.look}-${A.from}连续.jpg`))); console.log(jolt(r.P, r.H)); return; }
  if (!r.P || !r.H) { await r.close(); throw r.bad[0]; } const tags = Object.keys(r.P.pics), name = `${A.look}${A.pal === 'default' ? '' : '-' + A.pal}${three ? '-three' : ''}`;
  await r.close(); console.log(await sheet(r.P, r.H, tags, path.join(A.out, name + '.jpg'))); console.log(gaps(r.P, r.H, tags)); raw(A.raw, name, r.P, r.H);
  if (A.gate && !three) console.log(await gate(r.P, r.H, { 开场: '开场三', 划到一半: '划到一半', 判错: '判错', 错1秒: '错 1', 判对: '判对', 对1秒: '对 1', 站定: '站定' }, path.resolve(A.gate), name));
  if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
