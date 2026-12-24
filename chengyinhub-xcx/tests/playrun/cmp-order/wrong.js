#!/usr/bin/env node
'use strict';
// 排序判错的三种手法：左网页右小程序，每种拍「判错」「错 0.5 秒」「错 1 秒」。
//   node tests/playrun/cmp-order/wrong.js paper [--gate 目录] [--ways 到底,过缝,晚到]
//   到底：手一直按着捋到底。过缝：捋过第一条错的缝就松手。晚到：结果晚 0.55 秒，没回来就松手。
// 小程序三种都从掉心（整屏开始抖）那一帧数；网页到底也从掉心数，另两种网页松手不判，从松手数。
// 每一帧记工具在哪、裂了几道、抖没抖，打印出来：几道缝、工具有没有往回跳、裂开和掉心差几毫秒。
const fs = require('fs'), path = require('path');
const { both, gate, args, F } = require('../cmp-sorting/lib.js');
const A0 = process.argv.indexOf('--ways'), WAYS = A0 < 0 ? ['到底', '过缝', '晚到'] : process.argv.splice(A0, 2)[1].split(',');
const A = args(path.join(__dirname, 'gate')), LATE = 550, dir = path.resolve(A.gate || path.join(__dirname, 'gate'));
const pick = '(g, m) => ({ ph: g.ph, 工具: [g.tool.x, g.tool.y], 捋到: g.front, 裂: Object.keys(g.fault).join(), 到底: !!g.over, 交了: !!g.sent, 板: [g.top, g.h, m] })';
const state = {
  proto: `(() => { const X = JN.X(), G = X && X.ph === 'play' && JN._od.G(); return G ? (${pick})(G, G.n) : { ph: 'enter' }; })()`,
  shell: `(() => { const k = SHOT.live.kid(), q = k && k.game; return q ? (${pick})(Object.assign({}, q.model.g, { top: q.layout.top, h: q.layout.h }), q.model.g.n) : { ph: 'enter' }; })()`,
};
const jolted = (s) => s.抖;
const walk = (way) => async (S) => {
  await S.until((s) => s.ph === 'play', '能动'); await S.go(1000); await S.calm();
  await S.page.evaluate((st) => { const p = window.PUMP; window.LOG = []; window.PUMP = (ms) => { p(ms); const s = (0, eval)(st), q = TRACE[TRACE.length - 1], z = TRACE[0]; LOG.push([s.工具 ? s.工具[1] : 0, s.裂, !!z && Math.abs(q[0] - z[0]) + Math.abs(q[1] - z[1]) > 0.05, s.捋到]); }; }, S.isP ? state.proto : state.shell);
  const s = await S.st(), x = s.工具[0], y0 = s.工具[1] - 8, seam = s.板[0] + s.板[1];
  let up, n = 0;
  if (way === '到底') up = await S.drag([[x, y0], [x, s.板[0] + s.板[1] * s.板[2] + 38]], 1500, {}, true, S.isP ? (q) => q.到底 : jolted);
  else up = await S.drag([[x, y0], [x, seam + s.板[1] * 0.45]], way === '过缝' ? 700 : 420, {}, true, way === '过缝' ? (q) => { if (q.裂) n += 1; return n > 5; } : undefined);
  // 小程序要等结果和字浮出来才裂：手按着不放，裂开再过六帧才松
  if (way === '过缝' && n < 6) { await S.until((q) => q.裂, '裂'); await S.go(6 * F); }
  if (way !== '到底') { await up(); S.let = await S.page.evaluate(() => LOG.length); S.zero(); if (!S.isP) await S.until(jolted, '掉心'); }
  S.hit = await S.page.evaluate(() => LOG.length - 1);
  // 这一帧已经画过了：再走一帧拍，写 17 毫秒
  await S.at(F, '判错'); await S.at(500, '错 0.5 秒'); await S.at(1000, '错 1 秒'); if (way === '到底') await up(); S.log2 = await S.page.evaluate(() => LOG);
};
const say = (S) => {
  const L = S.log2, c = L.findIndex((q) => q[1]), j = L.findIndex((q) => q[2]), many = Math.max(...L.map((q) => (q[1] ? q[1].split(',').length : 0))); let back = 0; for (let i = 1; i < L.length; i++) back = Math.max(back, L[i - 1][0] - L[i][0]);
  const at = (i) => (i < 0 ? '没有' : Math.round((i - S.hit) * F) + ' ms'), y = (i) => (L[i] ? L[i][0].toFixed(1) : '—');
  return `${S.isP ? '网页  ' : '小程序'} 最多 ${many} 道缝；裂 ${at(c)}，抖 ${at(j)}${c >= 0 && j >= 0 ? `，裂了以后 ${Math.round((j - c) * F)} ms 才抖` : ''}；工具一帧最多往回 ${back.toFixed(1)} px；工具高 裂前 ${y(c - 1)} 裂时 ${y(c)} 抖时 ${y(S.hit)} 0.5 秒 ${y(S.hit + 30)} 1 秒 ${y(S.hit + 60)}${S.let ? `；松手 ${at(S.let)}` : ''}`;
};
(async () => {
  const T = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'], kit = { kit: { hasWord: true, items: [3, 1, 0, 2].map((i) => ({ id: `a${i + 1}`, label: T[i] })) } };
  let bad = 0;
  for (const way of WAYS) {
    const r = await both(Object.assign({ kind: 'order', state, walk: walk(way), kit, late: way === '晚到' ? LATE : 0, peek: { text: '末班船', at: { a1: 0, a2: 1, a3: 2, a4: 3 } } }, A)); await r.close();
    if (r.bad.length) { console.error(way, r.bad.map((e) => e.stack).join('\n')); bad = 1; continue; }
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'od-')); await gate(r.P, r.H, { 判错: '判错', '错0.5秒': '错 0.5 秒', 错1秒: '错 1 秒' }, tmp, 'x'); fs.mkdirSync(dir, { recursive: true });
    fs.readdirSync(tmp).forEach((f) => fs.copyFileSync(path.join(tmp, f), path.join(dir, `${A.look}-${f.startsWith('x-1') ? 3 : 4}-${f.slice(4, -4)}-${way}.jpg`))); fs.rmSync(tmp, { recursive: true });
    console.log(`${A.look} ${way}\n  ${say(r.P)}\n  ${say(r.H)}`); if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n'));
  }
  process.exit(bad);
})().catch((e) => { console.error(e); process.exit(1); });
