#!/usr/bin/env node
'use strict';
// 连线逐格对：左网页右小程序。
//   git worktree add ../proto origin/proto/dice-run
//   node tests/playrun/cmp-match/cmp.js paper [配色] [--out 目录] [--raw 目录] [--gate 目录：另存七张原尺寸单格] [--burst 目录：只拍判错后 400 毫秒的连续帧；加 --from 掉心：两边各从自己掉心那一刻数] [--way 站定：照样走完，只截最后那一格，配 --gate 只换那一张]
// 右边的次序两边给成一样；两边的随机数都停在 0.5（网页每条随机歪一点、错开一点，这里都是正的）。
// 每格的毫秒：开场从题打开；能动从撕开那张纸摆出来；错、对从判出来那一帧；全对从最后一对咬住；读从成品开始往上走。
const path = require('path');
const { both, sheet, gate, strip, jolt, gaps, args, raw } = require('../cmp-sorting/lib.js');
const A = args(path.join(__dirname, 'shots')), ORD = [2, 0, 3, 1];   // 从上到下是第几行的另一半
const pick = '(G, m) => { const r = (v) => Math.round(v * 100) / 100, S = G.S.slice().sort((a, b) => m.id(a) - m.id(b)); return { ph: "play", 条x: S.map((s) => r(s.x)), 条y: S.map((s) => r(s.y)), 抬起: S.map((s) => r(s.up)), 显出: S.map((s) => r(s.al)), 在第几格: S.map((s) => s.slot), 咬: G.R.map((x) => (x.t ? (x.ok && x.said ? "对" : x.said ? "错" : "碰") : "")), 弹开: G.R.map((x) => !!x.off), 右移: r(G.ox), 左弹: r(G.lx), 长合: r(G.fa), 完: !!G.fin, 摆法: m.at, 线高: G.H }; }';
const state = {
  proto: `(() => { const X = JN.X(); if (!X) return { ph: 'shut' }; if (X.ph === 'read' || X.ph === 'end') return { ph: X.ph }; const G = X.ph === 'play' && JN.test.match.G(); if (!G) return { ph: 'in' }; return (${pick})(G, { id: (s) => s.i, at: [Math.round((G.top + G.oy) * 10) / 10, Math.round(G.sc * 1000) / 1000] }); })()`,
  shell: `(() => { const v = SHOT.live.s._m.view(), k = SHOT.live.kid(), R = k && k.r; if (v.ph === 'read') return { ph: 'read' }; if (!R) return { ph: 'in' }; const c = document.querySelector('.qm__cv').getBoundingClientRect(), q = document.querySelector('.qm__cv').offsetWidth, z = c.width / q; return (${pick})(R.m.g, { id: (s) => Number(k.data.data.right[s.i].id.slice(1)), at: [Math.round((c.top + R.y * z) * 10) / 10, Math.round(z * 1000) / 1000] }); })()`,
};
const px = (g, x, y) => [(x + g.右移 - 195) * g.摆法[1] + 195, y * g.摆法[1] + g.摆法[0]];
// 第 i 行的另一半推到第 k 行：先平移到那一行，再往茬口按住
async function push(S, i, k, mid, stop) {
  const g = await S.st(), y0 = (g.在第几格[i] + 0.5) * g.线高, y1 = (k + 0.5) * g.线高, P = [px(g, 300, y0), px(g, 300, y1), px(g, 262, y1)], same = Math.abs(y0 - y1) < 1;
  return S.drag(same ? [P[1], P[2]] : P, same ? 420 : 660, mid, true, stop).then(async (up) => { if (!stop) return up; return up; });
}
async function walk(S) {
  if (A.way === '站定') { const at = S.at; S.at = (ms, k) => (k === '站定' ? at(ms, k) : S.go(S.t0 + ms - S.t)); }
  S.zero(); await S.at(300, '开场一'); await S.at(800, '开场二'); await S.at(1150, '开场三');
  await S.until((s) => s.ph === 'play', '能动'); await S.at(300, '能动'); await S.at(800, '撕开'); await S.at(2000, '能动两秒'); await S.at(2350, '示范起'); await S.at(2560, '示范最大'); await S.at(3000, '示范退'); await S.at(7560, '再示范');
  let g = await S.st(); const tap = async (p) => { const up = await S.drag([p, p], 33, {}, true); await up(); };
  await tap(px(g, 300, (g.在第几格[3] + 0.5) * g.线高)); S.zero(); await S.at(250, '点选'); await S.at(700, '点选停住'); await tap(px(g, 300, (g.在第几格[3] + 0.5) * g.线高)); await S.go(600);
  let up = await push(S, 2, 0, { 0.45: '拖到一半' }); await S.until((s) => s.咬[0] === '错', '判错'); await S.at(17, '判错'); await up(); await S.at(250, '错 0.25'); await S.at(500, '错 0.5'); await S.at(1000, '错 1'); await S.at(2000, '错 2'); await S.at(3000, '错 3'); await S.go(1500);
  for (let k = 0; k < 4; k++) { up = await push(S, k, k); await S.until((s) => s.咬[k] === '对', '判对'); await S.at(17, k === 3 ? '全对' : k ? '' : '判对'); await up(); if (!k) { await S.at(500, '对 0.5'); await S.at(1000, '对 1'); await S.at(2000, '对 2'); } else if (k < 3) await S.go(500); }
  await S.at(600, '全对 0.6'); await S.at(1000, '全对 1'); await S.at(1500, '全对 1.5'); await S.at(2000, '全对 2');
  await S.until((s) => s.ph === 'read', '读回复'); await S.at(300, '上移'); await S.at(1000, '回复 1'); await S.at(2000, '回复 2'); await S.at(3500, '站定');
}
// 只拍判错那一下的连续帧
async function burst(S) { await S.until((s) => s.ph === 'play', '能动'); await S.go(1500); await S.calm(); const up = await push(S, 2, 0); await S.until((s) => (A.from === '掉心' ? s.抖 : s.咬[0] === '错'), A.from); await S.burst(); await up(); await S.more(); }
(async () => {
  const L = ['屋里太安静了', '夜里看不成书', '信写好了，寄不出去', '那句话只录过一遍'], Q = ['收音机', '台灯', '邮票', '录音带'], id = (p, a, o) => o.map((i) => ({ id: p + (i + 1), label: a[i] }));
  const r = await both(Object.assign({ kind: 'match', state, walk: A.burst ? burst : walk, still: true, ord: ORD, kit: { kit: { left: id('l', L, [0, 1, 2, 3]), right: id('r', Q, ORD) } } }, A));
  if (A.burst) { await r.close(); if (r.bad.length) throw r.bad[0]; console.log(await strip(r.P, r.H, path.join(path.resolve(A.burst), `${A.look}-${A.from}连续.jpg`))); console.log(jolt(r.P, r.H)); return; }
  if (!r.P || !r.H) { await r.close(); throw r.bad[0]; } const tags = Object.keys(r.P.pics).filter(Boolean), name = A.look + (A.pal === 'default' ? '' : '-' + A.pal);
  if (A.way === '站定') { await r.close(); if (r.bad.length) throw r.bad[0]; console.log(await gate(r.P, r.H, { 开场: '', 拖到一半: '', 判错: '', 错1秒: '', 判对: '', 对1秒: '', 站定: '站定' }, path.resolve(A.gate), name)); [r.P, r.H].forEach((S) => console.log(name, S.isP ? '网页' : '小程序', JSON.stringify(S.log.站定))); return; }
  await r.close(); console.log(await sheet(r.P, r.H, tags, path.join(A.out, name + '.jpg'), { w: 176 })); console.log(gaps(r.P, r.H, tags)); raw(A.raw, name, r.P, r.H);
  if (A.gate) console.log(await gate(r.P, r.H, { 开场: '开场三', 拖到一半: '拖到一半', 判错: '判错', 错1秒: '错 1', 判对: '全对', 对1秒: '全对 1', 站定: '站定' }, path.resolve(A.gate), name));
  if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
