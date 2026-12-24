#!/usr/bin/env node
'use strict';
// node tests/playrun/q-small/word.js <主题> --raw <目录>：配了大词的排序题，左网页右小程序，能动那一刻和排对以后各一张。要 ../../proto（origin/proto/dice-run）。
// 题从服务器的回话开始走：sort 那一段 → pickPlayKit → 题壳。大词只在 run.words 里给，和手机上一样。放到改之前的那一笔上跑，出来的就是改前。
const path = require('path');
const { both, args, raw } = require('../cmp-sorting/lib.js'), { pickPlayKit } = require('../../../pages/play/utils/playkit-view.js');
const A = args(path.join(__dirname, 'shots'));
const pick = '(g, n) => ({ ph: g.ph, 工具: [g.tool.x, g.tool.y], 第几条: g.s.slice().sort((a, b) => n(a) - n(b)).map((s) => s.slot), 板: [g.top, g.h, g.s.length] })';
const state = {
  proto: `(() => { const X = JN.X(); if (!X) return { ph: 'shut' }; if (X.ph === 'read' || X.ph === 'end') return { ph: X.ph }; const G = X.ph === 'play' && JN._od.G(); return G ? (${pick})(G, (s) => s.i) : { ph: 'enter' }; })()`,
  shell: `(() => { const v = SHOT.live.s._m.view(), k = SHOT.live.kid(), q = k && k.game; if (v.ph === 'read') return { ph: 'read' }; return q ? Object.assign({ 栏宽: q.layout.cw, 缩: q.layout.ts, 大词: q.word }, (${pick})(Object.assign({}, q.model.g, { top: q.layout.top, h: q.layout.h }), (s) => Number(s.id.slice(1)))) : { ph: 'enter' }; })()`,
};
async function walk(S) {
  await S.until((s) => s.ph === 'play', '能动'); await S.at(300, '能动'); let s = await S.st();
  for (let k = 0; k < 4; k += 1) { s = await S.st(); const slot = s.第几条[k]; if (slot === k) continue; const y = (i) => s.板[0] + s.板[1] * (i + 0.5); await S.drag([[150, y(slot)], [158, y(k)]], 460); await S.go(500); }
  await S.go(700); s = await S.st(); const up = await S.drag([[s.工具[0], s.工具[1] - 8], [s.工具[0], s.板[0] + s.板[1] * s.板[2] + 38]], 1500, {}, true, (x) => x.ph === 'win'); await S.go(17); await up(); await S.at(1000, '排对');
}
(async () => {
  const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'];
  const k = pickPlayKit({ sessionId: 's1', version: 1, playKit: { sort: { prompt: '四截声音，先后是什么？', hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } } });
  const r = await both(Object.assign({ kind: 'order', state, walk, kit: { kit: { hasWord: k.hasWord === true, items: k.items } } }, A)); await r.close();
  raw(A.raw, A.look, r.P, r.H); console.log(A.look, JSON.stringify(r.H.log)); if (r.bad.length) { console.error(r.bad.map((e) => e.stack).join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
