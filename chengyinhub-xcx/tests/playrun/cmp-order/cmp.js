#!/usr/bin/env node
'use strict';
// 排序逐格对：左网页右小程序。
//   git worktree add ../proto origin/proto/dice-run
//   node tests/playrun/cmp-order/cmp.js paper [配色] [--way still 减弱动态] [--out 目录] [--raw 目录] [--gate 目录：另存五张原尺寸单格，判错的由 wrong.js 拍] [--burst 目录：只拍判错后 400 毫秒的连续帧；加 --from 掉心：两边各从自己掉心那一刻数]
// 两边从同一个乱序开始。每格的毫秒：开场从题打开；能动从开场那一下蹭完；拖从手按下；裂从第一条缝裂开；到底从工具走过底边；散从痕迹开始散；对从判对；读从成品开始往上走。
// 小程序第一条缝前要等服务器，这里回执下一帧就到；网页没有这一段。
const path = require('path');
const { both, sheet, gate, strip, jolt, gaps, args, raw } = require('../cmp-sorting/lib.js');
const A = args(path.join(__dirname, 'shots')), calm = A.way === 'still';
const pick = '(g, m) => { const r = (v) => Math.round(v * 100) / 100, S = g.s.slice().sort((a, b) => m.id(a) - m.id(b)); return { ph: g.ph, 工具: [r(g.tool.x), r(g.tool.y)], 捋到: r(g.front), 散: r(g.clr), 裂: Object.keys(g.fault).join(), 到底: !!g.over, 收: !!g.go, 条y: S.map((s) => r(s.y + s.oy)), 条x: S.map((s) => r(s.x + s.ox)), 显出: S.map((s) => r(s.a == null ? 1 : s.a)), 第几条: S.map((s) => s.slot), 板: [g.top, g.h, m.n] }; }';
const state = {
  proto: `(() => { const X = JN.X(); if (!X) return { ph: 'shut' }; if (X.ph === 'read' || X.ph === 'end') return { ph: X.ph }; const G = X.ph === 'play' && JN._od.G(); if (!G) return { ph: 'enter' }; return (${pick})(G, { id: (s) => s.i, n: G.n }); })()`,
  shell: `(() => { const v = SHOT.live.s._m.view(), k = SHOT.live.kid(), q = k && k.game; if (v.ph === 'read') return { ph: 'read' }; if (!q) return { ph: 'enter' }; const g = q.model.g; return (${pick})(Object.assign({}, g, { top: q.layout.top, h: q.layout.h }), { id: (s) => Number(s.id.slice(1)), n: g.n }); })()`,
};
const tool = (s) => [s.工具[0], s.工具[1] - 8], low = (s) => [s.工具[0], s.板[0] + s.板[1] * s.板[2] + 38];
async function walk(S) {
  S.zero();
  if (!calm) { await S.at(300, '开场一'); await S.at(800, '开场二'); await S.at(1300, '开场三'); await S.until((s) => s.ph === 'in', '条进来'); await S.at(300, '条进来'); await S.until((s) => s.ph === 'show', '示范'); await S.at(250, '示范起'); await S.at(480, '示范最大'); await S.at(800, '示范退'); }
  await S.until((s) => s.ph === 'play', '能动'); await S.at(50, '能动'); await S.at(300, '能动 0.3'); await S.at(2000, '能动两秒');
  let s = await S.st(); let up = await S.drag([tool(s), low(s)], 1500, { 0.22: '捋一点' }, true, (x) => !!x.裂); await S.at(17, '裂'); await S.at(250, '裂 0.25'); await S.at(500, '裂 0.5'); await S.at(1000, '裂 1');
  await up(); s = await S.st(); up = await S.drag([tool(s), low(s)], 700, {}, true, (x) => x.到底); await S.at(17, '到底'); await up(); await S.at(500, '到底 0.5'); await S.at(1000, '到底 1'); await S.at(1500, '到底 1.5'); await S.at(2500, '到底 2.5'); await S.at(4000, '到底 4');
  await S.until((x) => x.散 > 0, '痕迹散'); await S.at(33, '散'); await S.at(150, '散 0.15'); await S.at(300, '散 0.3'); await S.at(450, '散 0.45'); await S.at(900, '散 0.9'); await S.go(1200);
  let first = true;
  for (let k = 0; k < 4; k++) { s = await S.st(); const slot = s.第几条[k]; if (slot === k) continue; const y = (i) => s.板[0] + s.板[1] * (i + 0.5); await S.drag([[250, y(slot)], [258, y(k)]], 460, first ? { 0.5: '挪到一半' } : {}); if (first) { S.zero(); await S.at(100, '放下'); } first = false; await S.go(500); }
  await S.go(700); s = await S.st(); up = await S.drag([tool(s), low(s)], 1500, { 0.6: '再捋一半' }, true, (x) => x.ph === 'win'); await S.at(17, '判对'); await up(); await S.at(500, '对 0.5'); await S.at(1000, '对 1'); await S.at(1500, '对 1.5'); await S.at(2000, '对 2'); await S.at(2600, '对 2.6');
  await S.until((x) => x.ph === 'read', '读回复'); await S.at(300, '上移'); await S.at(1000, '回复 1'); await S.at(2000, '回复 2'); await S.at(3500, '站定');
}
// 只拍判错那一下的连续帧。一笔捋到底，从工具走过底边那一帧数：网页是这时掉心
async function burst(S) { await S.until((s) => s.ph === 'play', '能动'); await S.go(1000); await S.calm(); const s = await S.st(), up = await S.drag([tool(s), low(s)], 1500, {}, true, (x) => (A.from === '掉心' ? x.抖 : x.到底)); await S.burst(); await up(); await S.more(); }
(async () => {
  // 网页按题面算出来的乱序；小程序给成一样的。大词和「每条该在第几」真服务器答错时会给（peek），这里照给
  const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'], kit = { kit: { hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } };
  const r = await both(Object.assign({ kind: 'order', state, walk: A.burst ? burst : walk, kit, peek: { text: '末班船', at: { a1: 0, a2: 1, a3: 2, a4: 3 } }, reduced: calm }, A));
  if (A.burst) { await r.close(); if (r.bad.length) throw r.bad[0]; console.log(await strip(r.P, r.H, path.join(path.resolve(A.burst), `${A.look}-${A.from}连续.jpg`))); console.log(jolt(r.P, r.H)); return; }
  const tags = Object.keys(r.P.pics), name = A.look + (A.pal === 'default' ? '' : '-' + A.pal) + (calm ? '-still' : '');
  await r.close(); console.log(await sheet(r.P, r.H, tags, path.join(A.out, name + '.jpg'), { w: 176 })); console.log(gaps(r.P, r.H, tags)); raw(A.raw, name, r.P, r.H);
  if (A.gate && !calm) console.log(await gate(r.P, r.H, { 开场: '开场三', 捋到一半: '再捋一半', 判错: '', 错1秒: '', 判对: '判对', 对1秒: '对 1', 站定: '站定' }, path.resolve(A.gate), name));
  if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
