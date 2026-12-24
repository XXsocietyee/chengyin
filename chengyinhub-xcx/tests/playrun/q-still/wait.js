'use strict';
// still.test.js 用的：开一道题、答一次、把等结果那一段每一帧画的东西记下来比。单独一个文件，因为「把抖加回去」要另开进程再跑一遍。
const path = require('node:path'), assert = require('node:assert');
const phone = require('../feel/phone.js'), { KITS } = phone, V = require('../v-1/kits.js');
const C = path.resolve(__dirname, '../../../pages/playrun/components'), ALL = ['stardust', 'paper', 'survival', 'cyber'];
KITS.multi = Object.assign({ look: 'paper' }, V.KITS.multi); KITS.pics = Object.assign({ look: 'paper' }, V.KITS.pics);
/** 宠物那块画布不听：它自己在呼吸、说话 */
const ready = async (name, look) => { const P = await phone.ready(name, look); P.deaf = /rp|pet/; P.deep = true; return P; };
const at = (i) => ({ currentTarget: { dataset: { i } } });
const some = async (P, L) => { for (const i of L) { const k = P.kid(); if (k.m) { k.m.choose(i); k.kick(); } else if (k.scene) k.scene.tap(i); else k.r.m.choose(i); await P.go(300); } await P.go(600); P.s.onGo(); };
// 怎么答错一次
const K = {
  choice: async (P) => { const k = P.kid(); if (k.scene) k.onTap(at(0)); else k.onPick(at(0)); },
  multi: (P) => some(P, [0, 1]),
  image: async (P) => { P.kid().onPick(at(0)); },
  pics: (P) => some(P, [0, 2]),
  spell: async (P) => { const y = P.kid().play; y.tiles.tap(0); await P.go(1200); y.tiles.tap(5); await P.go(1200); y.tapGap(0); },
  order: async (P) => { P.kid().onRun(); },
  match: async (P) => { const { m } = P.kid().r; m.tap(0); await P.go(300); m.tapLeft(m.g.S[0].slot === 0 ? 1 : 0); },
  sorting: async (P) => { const e = P.kid()._e.model; e.G.L.rows.forEach((r, i) => e.tap(i)); await P.go(900); e.tap(-1); },
  story: async (P) => { P.kid().onTap(at(0)); },
  table: async (P) => { P.kid().m.choose(0); P.kid().kick(); await P.go(300); P.s.onGo(); },
};
// 只管明暗的：画布的 globalAlpha，着色器里整块多亮（I、dk、al、dm、uWait）；时间本身在走不算，着色器里用到时间的地方另一条测试看着
// A 是竹简的扬尘，着色器里没用到，真机收不到
const LIGHT = /^(globalAlpha|I|A|dk|al|dm|uWait|T|t|uT)(,|$|[\d.])/;
const lines = (s) => s.replace(/setData\{.*?\}(?=;)/g, '').split(';').filter((x) => x && !LIGHT.test(x));
async function frames(P, ms) { const L = []; P.take(); for (let t = 0; t < ms; t += 16) { await P.go(16); const x = lines(P.take()); if (x.length) L.push(x); } return L; }
/** 第几帧、哪一笔和前一帧不一样；都一样是 '' */
function moved(L) { for (let i = 1; i < L.length; i += 1) { const a = L[0], b = L[i]; for (let k = 0; k < Math.max(a.length, b.length); k += 1) if (a[k] !== b[k]) return `第 ${i} 帧：${a[k]} → ${b[k]}`; } return ''; }
/** 答一次，等结果的时候晃没晃 */
async function waiting(name, look) {
  const P = await ready(name, look);
  try {
    await K[name](P); for (let i = 0; i < 400 && !P.asked(); i += 1) await P.go(16); assert.ok(P.asked(), '没交出去');
    await P.go(P.kid().scene && !P.kid().scene.g.many ? 1500 : 700); return moved(await frames(P, 2300));    // 单选的句号先转过去再胀开，多等一会儿
  } finally { P.free(); }
}
module.exports = { C, ALL, K, KITS, V, ready, frames, moved, waiting };
