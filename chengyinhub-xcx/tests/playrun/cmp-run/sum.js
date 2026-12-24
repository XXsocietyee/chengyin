#!/usr/bin/env node
'use strict';
// 把 cmp.js --raw 存下的逐帧的数读成一张表：node tests/playrun/cmp-run/sum.js <目录>
// 每条两行，上面网页下面小程序。毫秒，0 是「错」露出来；工具一帧最多走几像素，捋到底以前和以后分开算。
const fs = require('fs'), path = require('path'), F = 16.5, dir = process.argv[2], r1 = (v) => Math.round(v * 10) / 10;
function one({ z, eyes: E }) {
  const ms = (i) => (i < 0 ? null : Math.round((i - z) * F)), from = (fn) => ms(E.findIndex((e, i) => i >= z && fn(e))), H = E.map((e, i) => (e.heart ? i : -1)).filter((i) => i >= 0), q0 = E[z - 1].q, end = E.findIndex((e) => e.over);
  const shake = Math.max(...E.slice(z, z + 40).map((e) => (e.q && q0 ? Math.abs(e.q[0] - q0[0]) : 0)));
  const jump = (a, b) => { let v = 0, at = 0; for (let i = Math.max(1, a); i < b; i += 1) { const d = Math.abs(E[i].tool - E[i - 1].tool); if (d > v) { v = d; at = i; } } return [r1(v), ms(at)]; };
  const red = [0, 100, 200, 300, 400, 500].map((m) => { const e = E[z + Math.round(m / F)]; return e.red ? e.red[0].toFixed(2) : '0.00'; }).join(' ');
  const o = { 抖: r1(shake), 最暗: Math.min(...E.slice(z).filter((e) => e.q).map((e) => e.q[2])), 开始暗: from((e) => e.q && e.q[2] < 0.97), 亮回来: ms(E.findIndex((e, i) => i > z + 45 && e.q && e.q[2] > 0.25 && E.slice(z, i).some((x) => x.q && x.q[2] < 0.3))), 红边: red, 心排出: from((e) => e.row), 亮几颗: [...new Set(E.slice(z).filter((e) => e.row).map((e) => e.on))].join('→'), 心排没: ms(E.findIndex((e, i) => i > z && E[i - 1].rowA > 0.02 && !(e.row && e.rowA > 0.02))), 大心飞: H.length ? ms(H[0]) : null, 碎完: H.length ? ms(H[H.length - 1]) : null, 气泡: from((e) => e.bub && e.bubA > 0.02), 那句话: from((e) => e.say), 球: from((e) => e.ball) };
  if (end > 0) Object.assign(o, { 捋到底: ms(end), 工具到底前: jump(0, end + 1), 工具到底后: jump(end + 1, E.length) });
  return o;
}
fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().forEach((f) => { const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); console.log(f.slice(0, -5)); console.log('  网页  ', JSON.stringify(one(j.p))); console.log('  小程序', JSON.stringify(one(j.h))); });
