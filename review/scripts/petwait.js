'use strict';
// 宠物没出来、一直不回话、报错、减弱动态：外壳会不会等它。每种题先错一次再答对，比「错完能动」「答对到能点继续」各要多少毫秒。QROOT=仓库 node petwait.js [主题]
process.env.QFAST = '1'; process.env.QDPR = '0.5'; process.env.QFRAME = '33'; const Q = require('./qshell.js'), { ANS } = Q;
const never = () => new Promise(() => {}), boom = () => { throw new Error('宠物坏了'); };
const PET = { 正常: null, 没出来: () => null, 一直不回: () => ({ good: never, bad: never, gone() {}, act: never }), 走掉了: () => ({ good: () => Promise.resolve(false), bad: () => Promise.resolve(false), gone() {}, act() {} }) };
async function one(name, look, pet, reduced, cut) {
  Q.reset(); Q.mode.gl = true; const P = Q.page({ name, look, how: 'dice', reduced }), sel = P.s.selectComponent.bind(P.s), h = Q.handOf(P); if (PET[pet]) P.s.selectComponent = (x) => (x === '.qs__pet' ? PET[pet]() : sel(x));
  const until = async (f, max) => { const t = P.t(); while (!f() && P.t() - t < max) await Q.go(20); return f() ? P.t() - t : -1; }; await Q.go(3000); let a = 0;
  if (name !== 'story') { for (let i = 0; i < 12 && !P.wrongs; i += 1) { await h(P, name === 'match' ? ANS.match[1].slice(0, 1) : ANS[name][1]); await Q.go(700); } a = await until(() => P.ph() === 'play' && !Q.waiting(P), 20000); if (cut) await Q.go(cut); }
  let b = -1; const t = P.t(); for (let i = 0; i < 24 && P.ph() !== 'read'; i += 1) { if (P.ph() === 'play' && !Q.waiting(P)) await h(P, ANS[name][0]); await Q.go(900); } if (P.ph() === 'read') { await until(() => P.s.data.view.show, 4000); b = P.t() - t; }
  await Q.go(200); const next = P.press((s) => s === '继续', P.s); await Q.go(1500); const r = [a, b, next && P.done.length === 1, Q.errs.slice(0, 1).join(), Q.left().length]; P.kill(); return r;
}
(async () => { let n = 0, bad = 0; for (const look of (process.argv[2] || 'paper,stardust,cyber,survival').split(',')) for (const name of Object.keys(ANS)) for (const reduced of [false, true]) { const base = await one(name, look, '正常', reduced); n += 1; for (const pet of Object.keys(PET)) for (const cut of [0, 600]) { const r = await one(name, look, pet, reduced, cut); n += 1; if (!r[2] || r[3] || r[4] || r[0] > base[0] + 40 || (!cut && r[1] > base[1] + 40)) { bad += 1; console.log('✗', look, name, pet, reduced ? '减弱' : '', cut, JSON.stringify(r), '正常', JSON.stringify(base)); } } }
  console.log(`${process.argv[2] || ''} 跑 ${n}，不对 ${bad}`); process.exit(0); })();
