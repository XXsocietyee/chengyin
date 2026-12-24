#!/usr/bin/env node
'use strict';
// 把 cmp.js --raw 存下的逐帧的数读成表：node tests/playrun/cmp-run/sum.js <目录> [--md]
// 毫秒，0 是题演出「错」那一帧，一帧 16.5。每件事差不超过两帧（33）、抖不超过 0.5 像素、最暗差不超过 0.02、红边每 100 毫秒差不超过 0.02，才算过；有一件超了就是没过，写明差多少。圆形句号的题面画在画布里，页面上那份本来就看不见，不拿它量明暗。
const fs = require('fs'), path = require('path'), F = 16.5, dir = process.argv[2], MD = process.argv.includes('--md'), r1 = (v) => Math.round(v * 10) / 10;
/** 一边：每件事第几毫秒 */
function one({ z, eyes: E }) {
  const ms = (i) => (i < 0 ? null : Math.round((i - z) * F)), first = (fn, from = z - 2) => ms(E.findIndex((e, i) => i >= from && fn(e, i))), lastOf = (fn) => E.reduce((a, e, i) => (fn(e) ? i : a), -1), end = (fn) => { const i = lastOf(fn); return i < 0 ? null : i === E.length - 1 ? '还在' : ms(i + 1); };
  const base = E[z - 1], rest = base.q || base.scr, at = (e) => (base.q ? e.q : e.scr), sh = E.slice(z, z + 40).map((e) => { const q = at(e); return q && rest ? q[0] - rest[0] : 0; }), mv = sh.map((v, i) => (Math.abs(v) > 0.15 ? i : -1)).filter((i) => i >= 0);
  const Q = E.map((e) => (e.q && !(base.q && base.q[2] === 0) ? e.q[2] : null)), low = Math.min(1, ...Q.slice(z, z + 150).filter((v) => v != null)), dim = Q.findIndex((v, i) => i >= z && v != null && v < 0.97 && v > 0), lowAt = Q.findIndex((v, i) => i >= z && v != null && v <= low + 0.005), n0 = (E.find((e) => e.row) || {}).on;
  const bub = E.map((e, i) => (i >= z && e.bub ? i : -1)).filter((i) => i >= 0), b0 = bub.length ? E[bub[Math.min(40, bub.length - 1)]].bub : null, full = bub.find((i) => E[i].bub[4] > 0.98), bye = b0 ? bub.find((i) => i > full && E[i].bub[4] < 0.98) : null, over = E.findIndex((e) => e.over);
  const slide = bub.length ? r1(Math.hypot(E[bub[0]].bub[0] - b0[0], E[bub[0]].bub[1] - b0[1])) : null, jump = (a, b) => { let v = 0; for (let i = Math.max(1, a); i < b; i += 1) v = Math.max(v, Math.abs(E[i].tool - E[i - 1].tool)); return r1(v); };
  const o = { 抖起: mv.length ? ms(z + mv[0]) : null, 抖完: mv.length ? ms(z + mv[mv.length - 1] + 1) : null, 红边起: first((e) => e.red && e.red[0] > 0.005), 心排出来: first((e) => e.row), 少一颗: first((e) => e.row && e.on < n0), 大心起飞: first((e) => e.heart), 碎完: end((e) => e.heart), 题面开始暗: dim < 0 ? null : ms(dim), 开始亮回来: dim < 0 ? null : ms(Q.findIndex((v, i) => i > lowAt && v > low + 0.01)), 心排没: first((e, i) => E[i - 1].row && E[i - 1].rowA > 0.02 && !(e.row && e.rowA > 0.02), z + 5), 那句话: first((e) => e.said, z), 气泡出来: ms(bub.length ? bub[0] : -1), 气泡满: ms(full == null ? -1 : full), 气泡开始淡: ms(bye == null ? -1 : bye), 气泡没了: bub.length ? end((e) => e.bub) : null, 恢复球: first((e) => e.ball) };
  return { o, 抖: r1(Math.max(0, ...sh.map(Math.abs))), 最暗: r1(low * 100) / 100, 红: [0, 100, 200, 300, 400, 500].map((m) => ((E[z + Math.round(m / F)].red || [0])[0])), 色: (E.find((e) => e.red && e.red[0] > 0.005) || { red: [0, ''] }).red[1], 滑: slide, 气泡在: b0 && b0.slice(0, 4), 话: b0 && b0[5], 题里话: (E.find((e, i) => i >= z && e.said) || { said: [] }).said[5], 亮: [n0, (E[lastOf((e) => e.row)] || {}).on].join('→'), 工具: E[z].tool == null ? null : [jump(1, over < 0 ? E.length : over), ms(over)] };
}
const read = (d) => fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => { const j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); return Object.assign(j, { P: one(j.p), H: one(j.h) }); });
/** 差在哪：[什么, 网页, 小程序, 差多少] */
function bad({ P, H }) {
  const out = []; Object.keys(P.o).forEach((k) => { const a = P.o[k], b = H.o[k]; if (a === b) return; if (typeof a !== 'number' || typeof b !== 'number') out.push([k, a == null ? '没有' : a, b == null ? '没有' : b, '一边没有']); else if (Math.abs(a - b) > 33) out.push([k, a, b, `${b > a ? '晚' : '早'} ${Math.abs(b - a)}`]); });
  if (Math.abs(P.抖 - H.抖) > 0.5) out.push(['抖几像素', P.抖, H.抖, r1(H.抖 - P.抖)]); if (Math.abs(P.最暗 - H.最暗) > 0.02) out.push(['题面最暗', P.最暗, H.最暗, r1((H.最暗 - P.最暗) * 100) / 100]);
  const red = Math.max(...P.红.map((v, i) => Math.abs(v - H.红[i]))); if (red > 0.02 || P.色 !== H.色) out.push(['红边深浅', P.红.map((v) => v.toFixed(2)).join(' '), H.红.map((v) => v.toFixed(2)).join(' '), red.toFixed(2)]);
  if (P.话 !== H.话) out.push(['气泡的话', P.话 || '没有', H.话 || '没有', '不同']); else if (P.气泡在 && H.气泡在) { const d = Math.max(...P.气泡在.map((v, i) => Math.abs(v - H.气泡在[i]))); if (d > 2.5) out.push(['气泡位置', P.气泡在.join(' '), H.气泡在.join(' '), r1(d)]); if (Math.abs(P.滑 - H.滑) > 8) out.push(['气泡从多远滑来', P.滑, H.滑, r1(H.滑 - P.滑)]); }
  if (P.题里话 !== H.题里话) out.push(['题里那句', P.题里话 || '没有', H.题里话 || '没有', '不同']); if (P.亮 !== H.亮) out.push(['亮几颗', P.亮, H.亮, '不同']); return out;
}
module.exports = { one, bad, read };
if (require.main === module) {
  const L = read(dir); if (MD) { const ks = Object.keys(L[0].P.o), v = (a, b) => (a == null && b == null ? '—' : typeof a === 'number' && typeof b === 'number' ? `${a} / ${b}${a === b ? '' : `（${b > a ? '+' : ''}${b - a}）`}` : `${a == null ? '没有' : a} / ${b == null ? '没有' : b}`); console.log(`| 图 | ${ks.join(' | ')} |\n|${'---|'.repeat(ks.length + 1)}`); L.forEach((j) => console.log(`| \`${j.name}\` | ${ks.map((k) => v(j.P.o[k], j.H.o[k])).join(' | ')} |`)); } else L.forEach((j) => { const b = bad(j); console.log(`${b.length ? '没过' : '过  '} ${j.name}${b.map((x) => `\n    ${x[0]}：网页 ${x[1]} / 小程序 ${x[2]}（${x[3]}）`).join('')}${j.P.工具 ? `\n    工具一帧最多：${j.P.工具[0]} / ${j.H.工具[0]}，到底 ${j.P.工具[1]} / ${j.H.工具[1]}` : ''}`); });
}
