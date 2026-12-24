'use strict';
// 竹简、排序：交出去没回音（8 秒算没交上），没点「再交一次」，判错自己到了。马上报一次「错」（掉心、抖、红边都从它算）；点了再交也只报一次。
// node chengyinhub-xcx/tests/playrun/feel/off.test.js
const { test } = require('node:test'), A = require('node:assert/strict');
const { ready } = require('./phone.js'), { LX } = require('../../../pages/playrun/components/q-order/layout.js');

/** how：null 不点，'tap' 点了再交等它演，'early' 点了再交马上就判 */
async function late(name, look, how) {
  const P = await ready(name, look);
  try {
    if (name === 'choice') P.kid().onPick({ currentTarget: { dataset: { i: 0 } } }); else P.kid().onRun();
    for (let i = 0; i < 300 && !P.asked(); i += 1) await P.go(16); A.ok(P.asked(), '没交出去');
    await P.go(8200); A.equal(P.s.data.st.off, true, '没算没交上');
    const pet = [], find = P.s.selectComponent; P.s.selectComponent = (q) => (q === '.qs__pet' ? { bad: () => pet.push(P.now()), gone() {}, act() {}, good() {} } : find.call(P.s, q));
    if (how) { P.s.onRetry(); await P.go(how === 'early' ? 40 : 3000); }
    const n = P.feels.length, t0 = P.now(); P.judge(); await P.go(9000);
    const bad = P.feels.slice(n).filter((x) => x[1] === 'wrong').map((x) => x[0] - t0);
    return { bad, pet: pet.map((x) => x - t0), ph: P.s._m.view().ph };
  } finally { P.free(); }
}
for (const [name, look] of [['choice', 'paper'], ['choice', 'cyber'], ['order', 'stardust'], ['order', 'survival']]) {
  test(`${name} ${look}：没点再交，判错到了马上报一次`, async () => {
    const r = await late(name, look, null); A.equal(r.bad.length, 1, `报了 ${r.bad.length} 次`); A.ok(r.bad[0] <= 34, `${r.bad[0]} 毫秒才报`); A.ok(r.pet.length === 1 && r.pet[0] < 2600, `宠物 ${r.pet}`); A.equal(r.ph, 'play');
  });
  test(`${name} ${look}：点了再交，也只报一次`, async () => {
    for (const how of ['tap', 'early']) { const r = await late(name, look, how); A.equal(r.bad.length, 1, `${how} 报了 ${r.bad.length} 次 ${r.bad}`); A.equal(r.ph, 'play'); }
  });
}
