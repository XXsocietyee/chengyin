'use strict';
// 每种题的每一步：手停 3 秒，画面自己演一遍；再停 5 秒左右演第二遍；最多两遍；不交卷；手一碰就停。node --test tests/playrun/hint-q/hint.test.js ；KIND=order 只跑一种
// 真外壳、真题组件、假画布。
const test = require('node:test'), A = require('node:assert/strict');
const { ready, KITS } = require('../feel/phone.js'), V = require('../v-1/kits.js');
const { STEPS, playing, model, touch } = require('./hands.js');
KITS.multi = { look: 'paper', ...V.KITS.multi }; KITS.pics = { look: 'paper', ...V.KITS.pics };
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], only = process.env.KIND ? process.env.KIND.split(',') : null;
/** 走 sec 秒，记下每一遍从第几秒开始 */
async function watch(P, name, sec) { const at = []; let on = playing(P, name), end = -1;   // 手碰上来那一刻正在收的不算
   for (let t = 0; t < sec; t += 0.032) { await P.go(32); const x = playing(P, name); if (x && !on && t - end > 1.2) at.push(t); if (x || on) end = t; on = x; } return at; }

for (const [name, say, go] of STEPS) if (!only || only.includes(name)) for (const look of LOOKS) {
  const open = say === '刚打开';
  test(`${name} ${look}：${say}，停 3 秒就示范，一共两遍，不交`, async () => {
    const P = await ready(name, look);
    try {
      const n = () => P.acts.filter((a) => (P.want ? /check/ : /check|kitaction/).test(a[1].type)).length;   // 判对以后整份补交是外壳自己发的，不算
      await go(P); if (P.want) P.judge();
      const was = n(), at = await watch(P, name, 24);
      if (open) A.ok(at.length <= 2, `又演了 ${at.length} 遍`);          // 开题到能动的那几秒里可能已经演了第一遍
      else { A.equal(at.length, 2, `演了 ${at.length} 遍：${at.map((x) => x.toFixed(2))}`); A.ok(at[0] <= 3.35, `第 ${at[0].toFixed(2)} 秒才演`); A.ok(at[1] - at[0] <= 8.2, `隔 ${(at[1] - at[0]).toFixed(2)} 秒`); }
      A.equal(n(), was, '替他交了');
    } finally { P.free(); }
  });
}
for (const name of ['choice', 'multi', 'image', 'spell', 'order', 'match', 'sorting', 'story']) if (!only || only.includes(name)) for (const look of LOOKS) test(`${name} ${look}：从能动开始数，头一遍不晚于 3 秒`, async () => {
  const { phone } = require('../feel/phone.js'), P = phone(16); P.open(name, null, look);
  try { for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); let t = 0; const m = () => model(P); for (; t < 5 && !(m() && playing(P, name)); t += 0.032) await P.go(32); A.ok(t <= 4.1, `出题以后 ${t.toFixed(2)} 秒`); } finally { P.free(); }   // 出题到能动最多 1.1 秒
});
